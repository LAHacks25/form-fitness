"""Flask extension singletons — instantiated unbound, init_app() called by create_app."""
from flask_bcrypt import Bcrypt
from flask_login import LoginManager


bcrypt = Bcrypt()
login_manager = LoginManager()
