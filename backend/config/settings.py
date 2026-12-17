
"""
Django settings for config project.
Al-Harmain Khushbo Mahal POS
"""

from pathlib import Path
from datetime import timedelta
import os

from dotenv import load_dotenv


# =====================================================
# BASE DIRECTORY AND ENVIRONMENT
# =====================================================

BASE_DIR = Path(__file__).resolve().parent.parent

# Load private environment variables from backend/.env
# Existing system environment variables take priority.
load_dotenv(BASE_DIR / ".env", override=False)


# =====================================================
# SECURITY SETTINGS
# =====================================================

SECRET_KEY = os.getenv("DJANGO_SECRET_KEY")

if not SECRET_KEY:
    raise ValueError(
        "DJANGO_SECRET_KEY is missing. Configure it in the .env file."
    )

DEBUG = os.getenv("DJANGO_DEBUG", "False").lower() == "true"

ALLOWED_HOSTS = [
    host.strip()
    for host in os.getenv(
        "DJANGO_ALLOWED_HOSTS",
        "127.0.0.1,localhost"
    ).split(",")
    if host.strip()
]


# =====================================================
# DESKTOP APPLICATION MODE
# =====================================================

DESKTOP_MODE = os.environ.get("ALHARMAIN_DESKTOP") == "1"


# =====================================================
# APPLICATION DEFINITION
# =====================================================

INSTALLED_APPS = [
    # Django apps
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",

    # Third-party apps
    "corsheaders",
    "rest_framework",

    # Project apps
    "apps.accounts",
    "apps.catalog",
    "apps.stock",
    "apps.customers",
    "apps.sales",
    "apps.suppliers",
    "apps.system",
    "apps.dashboard",
]


# =====================================================
# MIDDLEWARE
# =====================================================

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]


# =====================================================
# URL AND WSGI CONFIGURATION
# =====================================================

ROOT_URLCONF = "config.urls"

WSGI_APPLICATION = "config.wsgi.application"


# =====================================================
# TEMPLATES
# =====================================================

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]


# =====================================================
# DATABASE CONFIGURATION
# =====================================================

if DESKTOP_MODE:

    # Desktop database location
    DATA_DIR_VALUE = os.environ.get("ALHARMAIN_DATA_DIR")

    if not DATA_DIR_VALUE:
        raise ValueError(
            "ALHARMAIN_DATA_DIR must be provided in desktop mode."
        )

    DATA_DIR = Path(DATA_DIR_VALUE)
    DATA_DIR.mkdir(parents=True, exist_ok=True)

    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": DATA_DIR / "database.sqlite3",
        }
    }

    # Customer uploads stored outside installation directory
    MEDIA_ROOT = DATA_DIR / "media"
    MEDIA_ROOT.mkdir(parents=True, exist_ok=True)

else:

    # Normal development configuration
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR / "db.sqlite3",
        }
    }


# =====================================================
# PASSWORD VALIDATION
# =====================================================

AUTH_PASSWORD_VALIDATORS = [
    {
        "NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.CommonPasswordValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.NumericPasswordValidator",
    },
]


# =====================================================
# INTERNATIONALIZATION
# =====================================================

LANGUAGE_CODE = "en-us"

TIME_ZONE = "UTC"

USE_I18N = True

USE_TZ = True


# =====================================================
# STATIC FILES
# =====================================================

STATIC_URL = "static/"


# =====================================================
# EMAIL CONFIGURATION
# =====================================================

EMAIL_BACKEND = (
    "django.core.mail.backends.console.EmailBackend"
)


# =====================================================
# CORS CONFIGURATION
# =====================================================

CORS_ALLOWED_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:4173",
]


# =====================================================
# DJANGO REST FRAMEWORK
# =====================================================

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "apps.system.authentication.CustomUserJWTAuthentication",
    ],
}


# =====================================================
# SIMPLE JWT
# =====================================================

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=15),
    "REFRESH_TOKEN_LIFETIME": timedelta(hours=12),
    "AUTH_HEADER_TYPES": ("Bearer",),
}


# =====================================================
# OFFLINE DESKTOP SHOP REGISTRATION
# =====================================================

ALHARMAIN_REGISTRATION_CODE_HASH = os.getenv(
    "ALHARMAIN_REGISTRATION_CODE_HASH",
    ""
)
