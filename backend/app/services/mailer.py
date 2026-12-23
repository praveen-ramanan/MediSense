"""Outgoing email. No mail provider is connected yet, so messages go to the server window.

To send real email, replace the body of `send`. Callers do not change.
"""

import logging

logger = logging.getLogger("medisense.mail")


def send(to: str, subject: str, body: str) -> None:
    logger.warning("\n--- EMAIL (not sent, no provider connected) ---\nTo: %s\nSubject: %s\n\n%s\n---", to, subject, body)
