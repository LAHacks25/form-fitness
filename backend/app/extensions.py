"""Flask extension singletons — instantiated unbound, init_app() called by create_app."""
from flask_bcrypt import Bcrypt
from flask_login import LoginManager
from flask_sock import Sock


bcrypt = Bcrypt()
login_manager = LoginManager()
sock = Sock()
