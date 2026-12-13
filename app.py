import os
import secrets
import sqlite3
import tomllib
from datetime import datetime
from pathlib import Path
from flask import Flask, request, session, jsonify, abort
from werkzeug.security import generate_password_hash, check_password_hash
from contextlib import closing

data = Path(os.getenv("DATA_DIR", "data"))
data.mkdir(exist_ok=True)
app = Flask(__name__, static_folder="public", static_url_path="/assets")
with closing(sqlite3.connect(data / "agenda.db")) as db:
    db.executescript("""
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS config(id INTEGER PRIMARY KEY, secret TEXT);
    CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT UNIQUE COLLATE NOCASE, password TEXT);
    CREATE TABLE IF NOT EXISTS administrator (
        slot INTEGER PRIMARY KEY CHECK (slot = 1),
        user_id INTEGER NOT NULL REFERENCES users(id)
    );
    CREATE TRIGGER IF NOT EXISTS assign_first_admin AFTER INSERT ON users
    BEGIN
        INSERT OR IGNORE INTO administrator(slot, user_id) VALUES(1, NEW.id);
    END;
    INSERT OR IGNORE INTO administrator(slot, user_id)
        SELECT 1, id FROM users ORDER BY id LIMIT 1;
    CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY, owner INTEGER REFERENCES users(id), title TEXT, start TEXT, end TEXT, place TEXT);
    """)
    db.execute("INSERT OR IGNORE INTO config VALUES(1,?)", (secrets.token_hex(32),))
    db.commit()
    app.secret_key = db.execute("SELECT secret FROM config").fetchone()[0]
app.config.update(MAX_CONTENT_LENGTH=16384, SESSION_COOKIE_SAMESITE="Lax",
                  SESSION_COOKIE_SECURE=os.getenv("COOKIE_SECURE") == "1")

def registro_abierto():
    archivo = Path(__file__).parent / "config" / "registro.toml"
    try:
        with archivo.open("rb") as stream:
            return tomllib.load(stream).get("registro_abierto") is True
    except (OSError, ValueError):
        app.logger.warning("No se pudo leer registro.toml. Registro cerrado.")
        return False

@app.get("/api/registro")
def estado_registro():
    return jsonify(abierto=registro_abierto()), {"Cache-Control": "no-store"}

@app.get("/")
def index():
    return app.send_static_file("index.html")

@app.route("/api/<action>", methods=["GET", "POST"])
def api(action):
    fields = request.get_json() if request.method == "POST" else {}
    if not isinstance(fields, dict):
        abort(400)
    def field(key, limit, required=True):
        value = fields.get(key, "")
        if not isinstance(value, str):
            abort(400)
        if key != "password":
            value = value.strip()
        if len(value) > limit or (required and not value):
            abort(400)
        return value
    with closing(sqlite3.connect(data / "agenda.db", timeout=10)) as db, db:
        db.row_factory = sqlite3.Row
        if request.method == "POST" and action in ("login", "register"):
            name, password = field("name", 60), field("password", 256)
            if action == "register":
                if not registro_abierto():
                    return jsonify(error="El registro de nuevas cuentas está cerrado."), 403
                if len(password) < 10:
                    return jsonify(error="Usa una contraseña de al menos 10 caracteres."), 400
                try:
                    db.execute("INSERT INTO users(name,password) VALUES(?,?)", (name, generate_password_hash(password)))
                except sqlite3.IntegrityError:
                    return jsonify(error="Ese nombre de usuario ya está registrado."), 409
            user = db.execute("SELECT * FROM users WHERE name=?", (name,)).fetchone()
            if not user or not check_password_hash(user["password"], password):
                return jsonify(error="Revisa tu usuario y contraseña."), 401
            session.clear()
            session["id"] = user["id"]
            return jsonify(ok=True)
        uid = session.get("id")
        if not uid:
            return jsonify(error="Inicia sesión para ver el calendario."), 401
        is_admin = db.execute("SELECT 1 FROM administrator WHERE user_id=?", (uid,)).fetchone() is not None
        if request.method == "GET" and action == "agenda":
            rows = db.execute("SELECT events.*, users.name FROM events JOIN users ON owner=users.id ORDER BY start,id")
            return jsonify(user=uid, is_admin=is_admin, events=[dict(r) for r in rows])
        if request.method != "POST":
            abort(405)
        if action == "logout":
            session.clear()
        elif action in ("save", "delete"):
            eid = fields.get("id")
            if eid is not None and type(eid) != int:
                abort(400)
            if action == "delete":
                result = db.execute("DELETE FROM events WHERE id=? AND (owner=? OR ?)", (eid, uid, is_admin))
            else:
                title, start, end, place = field("title",120), field("start",16), field("end",16), field("place",180,False)
                try:
                    for date in (start, end):
                        if datetime.strptime(date,"%Y-%m-%dT%H:%M").isoformat(timespec="minutes") != date:
                            raise ValueError()
                except ValueError:
                    abort(400)
                if start >= end:
                    return jsonify(error="El final debe ser posterior al inicio."), 400
                if eid is None:
                    db.execute("INSERT INTO events(title,start,end,place,owner) VALUES(?,?,?,?,?)",(title,start,end,place,uid))
                    return jsonify(ok=True)
                result = db.execute("UPDATE events SET title=?, start=?, end=?, place=? WHERE id=? AND (owner=? OR ?)", (title,start,end,place,eid,uid,is_admin))
            if result.rowcount != 1:
                abort(404)
        else:
            abort(404)
        return jsonify(ok=True)
