from flask import Blueprint, jsonify

from db import get_db

bp = Blueprint("categories", __name__)

@bp.route("/population", methods=["GET"])
def population_per_category():
    # To do: population count per AQI Category (Our query 2 from Database Design.md)
    return jsonify(message="Not implemented"), 501