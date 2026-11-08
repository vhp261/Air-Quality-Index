import pymysql
import pymysql.cursors
from flask import current_app, g

def get_db():
    """Open one MySQL connection per request (reused within the request)."""
    if "db" not in g:
        cfg = current_app.config
        g.db = pymysql.connect(
            host=cfg["DB_HOST"],
            port=int(cfg["DB_PORT"]),
            user=cfg["DB_USER"],
            password=cfg["DB_PASSWORD"],
            database=cfg["DB_NAME"],
            charset="utf8mb4",
            cursorclass=pymysql.cursors.DictCursor,
        )
    return g.db

def close_db(exception=None):
    db = g.pop("db", None)
    if db is not None:
        db.close()