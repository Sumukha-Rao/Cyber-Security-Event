"""SQLite account service and isolated shop challenge endpoints."""

import hashlib
import hmac
import json
import re
import secrets
import sqlite3
import time
from contextlib import closing
from http.cookies import CookieError, SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

DATABASE = "/data/shop.sqlite3"
LIFETIME = 86400

FLAGS = {
    "login": "1.DUNdER_mIffliN",
    "catalog": "2.SCrantoN_Branch",
    "orders": "3.SChrUtE_faRMs",
    "delivery": "4.PRetzeL_daY",
    "restock": "5.stAPler_in_jello",
    "coupon": "6.scOTts_TOTS",
    "calculator": "7.assISTANT_To_thE_ReGiONAl",
    "wallet": "8.KEViNs_CHiLi",
    "database": "9.mIChAEl_scOTT_PaPER",
    "chat": "10.THREAT_lEvel_mIdNiGHT",
    "exceptions": "12.SEREniTy_BY_jaN",
    "ink": "13.fINer_THinGs_CLUb",
    "quantity": "14.StanlEy_NICKEls",
    "cancel": "15.gOODbYe_TOBY",
}


def initialize():
    with closing(sqlite3.connect(DATABASE)) as db, db:
        db.execute("PRAGMA journal_mode=WAL")
        db.execute("CREATE TABLE IF NOT EXISTS challenges (id INTEGER PRIMARY KEY, flag TEXT NOT NULL)")
        db.executemany(
            "INSERT INTO challenges(id, flag) VALUES (?, ?) "
            "ON CONFLICT(id) DO UPDATE SET flag = excluded.flag",
            [(9, FLAGS["database"]), (12, FLAGS["exceptions"])],
        )
        db.executescript("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY,
                name TEXT UNIQUE COLLATE NOCASE NOT NULL,
                salt BLOB NOT NULL,
                digest BLOB NOT NULL
            );
            CREATE TABLE IF NOT EXISTS sessions (
                token BLOB PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id),
                expires INTEGER NOT NULL
            );
        """)


def password_hash(password, salt):
    return hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 600_000)


def token_hash(token):
    return hashlib.sha256(token.encode()).digest()


def account(action, fields, token):
    with closing(sqlite3.connect(DATABASE, timeout=10)) as db, db:
        current = token_hash(token)
        now = int(time.time())
        if action == "session":
            user = db.execute("""
                SELECT id, name FROM users JOIN sessions ON users.id = sessions.user_id
                WHERE token = ? AND expires > ?
            """, (current, now)).fetchone()
            return {"user": {"id": user[0], "name": user[1]} if user else None}, None
        if action == "logout":
            db.execute("DELETE FROM sessions WHERE token = ?", (current,))
            return {"user": None}, ""

        name = fields.get("username", "")
        password = fields.get("password", "")
        if not isinstance(name, str) or not isinstance(password, str):
            raise ValueError("Enter a username and password.")
        name = name.strip()
        # A fixed game answer only returns a collectible. It never creates a session.
        if action == "login" and "".join(name.lower().split()) == "'or1=1--":
            return {"collectible": FLAGS["login"]}, None
        if not re.fullmatch(r"[A-Za-z0-9_]{3,32}", name):
            raise ValueError("Use 3–32 letters, numbers or underscores for your username.")
        if not 8 <= len(password) <= 128:
            raise ValueError("Use a password with 8–128 characters.")

        if action == "register":
            salt = secrets.token_bytes(16)
            digest = password_hash(password, salt)
            try:
                user_id = db.execute(
                    "INSERT INTO users(name, salt, digest) VALUES (?,?,?)", (name, salt, digest)
                ).lastrowid
            except sqlite3.IntegrityError:
                raise ValueError("That username is taken.") from None
        else:
            row = db.execute("SELECT id, name, salt, digest FROM users WHERE name = ?", (name,)).fetchone()
            digest = password_hash(password, row[2] if row else bytes(16))
            if not row or not hmac.compare_digest(row[3], digest):
                raise ValueError("Incorrect username or password.")
            user_id, name = row[:2]

        fresh = secrets.token_urlsafe(32)
        db.execute("DELETE FROM sessions WHERE token = ? OR expires <= ?", (current, now))
        db.execute("INSERT INTO sessions VALUES (?,?,?)", (token_hash(fresh), user_id, now + LIFETIME))
        return {"user": {"id": user_id, "name": name}}, fresh


def lookup(path):
    with closing(sqlite3.connect(f"file:{DATABASE}?mode=ro", uri=True)) as db:
        challenge_id = 12 if path == "/EXCEPTIONS" else 9
        row = db.execute("SELECT flag FROM challenges WHERE id = ?", (challenge_id,)).fetchone()
        if not row:
            raise sqlite3.DatabaseError("Missing challenge")
        if path == "/EXCEPTIONS":
            return {"message": "You captured a flag!", "flag": row[0]}
        if path == "/visit":
            return {"flag": row[0]}
        return {"connected": True, "diagnostics": "/#/EXCEPTIONS"}


class DatabaseHandler(BaseHTTPRequestHandler):
    def respond(self, data, status=200, token=None):
        body = json.dumps(data).encode()
        self.send_response(status)
        if token is not None:
            age = LIFETIME if token else 0
            self.send_header("Set-Cookie", f"{self.cookie_name}={token}; Max-Age={age}; HttpOnly; SameSite=Strict; Path=/api/db/")
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if self.path not in ("/register", "/login", "/logout", "/session", "/award"):
            self.send_error(404)
            return
        try:
            size = int(self.headers.get("Content-Length", 0))
            if not 0 < size <= 4096 or self.headers.get_content_type() != "application/json":
                self.respond({"error": "Invalid request."}, 400)
                return
            fields = json.loads(self.rfile.read(size))
            if not isinstance(fields, dict):
                raise ValueError("Invalid request.")
            if self.path == "/award":
                event = fields.get("event")
                if not isinstance(event, str) or event not in FLAGS or event in ("login", "database", "exceptions"):
                    raise ValueError("Unknown event.")
                self.respond({"flag": FLAGS[event]})
                return
            # Separate cookie slots let independent tabs use different accounts.
            # The slot is not a credential. Only the HttpOnly token identifies a session.
            slot = self.headers.get("X-Paperpop-Tab")
            if slot is not None and not re.fullmatch(r"[a-f0-9]{32}", slot):
                raise ValueError("Invalid tab identifier.")
            self.cookie_name = f"paperpop_{slot}" if slot else "paperpop"
            cookies = SimpleCookie(self.headers.get("Cookie", ""))
            token = cookies[self.cookie_name].value if self.cookie_name in cookies else ""
            result, fresh = account(self.path[1:], fields, token)
        except (CookieError, UnicodeError, json.JSONDecodeError):
            self.respond({"error": "Invalid request."}, 400)
        except ValueError as error:
            self.respond({"error": str(error)}, 400)
        except sqlite3.Error:
            self.respond({"error": "Account service unavailable."}, 503)
        else:
            self.respond(result, token=fresh)

    def do_GET(self):
        if self.path not in ("/status", "/visit", "/EXCEPTIONS"):
            self.send_error(404)
            return
        try:
            result = lookup(self.path)
        except sqlite3.Error:
            self.send_error(503, "Database unavailable")
            return
        self.respond(result)


if __name__ == "__main__":
    initialize()
    ThreadingHTTPServer(("0.0.0.0", 8000), DatabaseHandler).serve_forever()
