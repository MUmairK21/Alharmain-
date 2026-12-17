
import os
from pathlib import Path

from django.core.management import call_command

# Use a supplied data directory, or fall back to the Windows default.
default_data_dir = (
    Path(os.environ.get("LOCALAPPDATA", Path.home() / "AppData/Local"))
    / "AlHarmainKhushboMahal"
)

APP_DATA_DIR = Path(
    os.environ.get("ALHARMAIN_DATA_DIR", str(default_data_dir))
).expanduser()

APP_DATA_DIR.mkdir(parents=True, exist_ok=True)

os.environ["DJANGO_SETTINGS_MODULE"] = "config.settings"
os.environ["ALHARMAIN_DESKTOP"] = "1"
os.environ["ALHARMAIN_DATA_DIR"] = str(APP_DATA_DIR)

from django.core.wsgi import get_wsgi_application
from waitress import serve

application = get_wsgi_application()

if __name__ == "__main__":
    print("Starting Al-Harmain Khushbo Mahal backend...")
    print(f"Database location: {APP_DATA_DIR}")
    print("Applying database migrations...")

    call_command("migrate", interactive=False, verbosity=1)

    print("Database migrations completed.")
    print("Backend address: http://127.0.0.1:8000")

    serve(
        application,
        host="127.0.0.1",
        port=8000,
    )
