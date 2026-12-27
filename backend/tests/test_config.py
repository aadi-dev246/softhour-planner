import pytest
from pydantic import ValidationError

from app.core.config import Settings


def _valid_prod_kwargs():
    return {
        "ENVIRONMENT": "production",
        "DEBUG": False,
        "COOKIE_SECURE": True,
        "COOKIE_SAMESITE": "lax",
        "JWT_SECRET_KEY": "a-very-strong-production-secret-key-at-least-32-chars",
        "CORS_ORIGINS": ["https://planner.example.com"],
        "DATABASE_URL": "mysql+pymysql://softhour_app:StrongProdPass99@db:3306/softhour_planner?charset=utf8mb4",
    }


def test_valid_production_settings_pass():
    cfg = Settings(**_valid_prod_kwargs(), _env_file=None)
    assert cfg.ENVIRONMENT == "production"
    assert cfg.DEBUG is False
    assert cfg.COOKIE_SECURE is True


@pytest.mark.parametrize(
    "override",
    [
        {"DEBUG": True},
        {"COOKIE_SECURE": False},
        {"JWT_SECRET_KEY": "short"},
        {"JWT_SECRET_KEY": "replace-with-a-strong-32-plus-character-random-secret"},
        {"CORS_ORIGINS": []},
        {"CORS_ORIGINS": ["*"]},
        {"CORS_ORIGINS": ["http://planner.example.com"]},
        {"DATABASE_URL": "mysql+pymysql://root:your_password@db:3306/softhour_planner"},
        {"DATABASE_URL": "mysql+pymysql://root:password@db:3306/softhour_planner"},
    ],
)
def test_invalid_production_settings_fail_fast_without_exposing_secrets(override):
    kwargs = _valid_prod_kwargs()
    kwargs.update(override)
    with pytest.raises(ValidationError) as exc_info:
        Settings(**kwargs, _env_file=None)
    err_text = str(exc_info.value)
    assert "StrongProdPass99" not in err_text
    assert "a-very-strong-production-secret-key-at-least-32-chars" not in err_text


def test_development_settings_preserve_local_defaults():
    cfg = Settings(
        ENVIRONMENT="development",
        DEBUG=True,
        COOKIE_SECURE=False,
        JWT_SECRET_KEY="",
        _env_file=None,
    )
    assert cfg.ENVIRONMENT == "development"
    assert len(cfg.JWT_SECRET_KEY) >= 32
