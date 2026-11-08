from flask import Flask, jsonify, render_template

from config import Config
from db import close_db, get_db
from routes.categories import bp as categories_bp
from routes.cities import bp as cities_bp
from routes.countries import bp as countries_bp


def create_app():
    app = Flask(
        __name__,
        template_folder="../frontend/templates",
        static_folder="../frontend/static",
    )
    app.config.from_object(Config)
    app.teardown_appcontext(close_db)

    app.register_blueprint(cities_bp, url_prefix="/api/cities")
    app.register_blueprint(countries_bp, url_prefix="/api/countries")
    app.register_blueprint(categories_bp, url_prefix="/api/categories")

    @app.route("/")
    def index():
        return render_template("index.html")

    @app.route("/api/health")
    def health():
        """Check that the server can reach the database."""
        cursor = get_db().cursor()
        cursor.execute("SELECT 1")
        cursor.fetchall()
        cursor.close()
        return jsonify(status="ok")

    return app

if __name__ == "__main__":
    create_app().run(debug=True)
