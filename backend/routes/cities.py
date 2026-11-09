from flask import Blueprint, jsonify

from db import get_db

bp = Blueprint("cities", __name__)
