"""Default SDLC roles in initial project order, also used by the offline SQL importer."""

STAGE_DEFAULTS = (
    ("analysis", "تحلیل", "", True),
    ("backend", "توسعه بکند", "", False),
    ("backend_review", "کد ریویو توسعه بکند", "", True),
    ("frontend", "توسعه فرانت", "", False),
    ("frontend_review", "کد ریویو توسعه فرانت", "", True),
    ("qa", "توسعه تست", "", True),
)
