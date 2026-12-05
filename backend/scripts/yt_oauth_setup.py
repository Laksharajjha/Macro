"""One-time local OAuth2 consent helper to generate YT_REFRESH_TOKEN for .env / GitHub Secrets."""

from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path

from dotenv import load_dotenv
from google_auth_oauthlib.flow import InstalledAppFlow

SCOPES = [
    "https://www.googleapis.com/auth/youtube.upload",
    "https://www.googleapis.com/auth/youtube.force-ssl",
]


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Authorize YouTube Data API v3 and print YT_REFRESH_TOKEN."
    )
    parser.add_argument(
        "--client-secrets",
        type=Path,
        default=None,
        help="Optional path to Google OAuth client_secret.json file.",
    )
    args = parser.parse_args()

    backend_dir = Path(__file__).resolve().parents[1]
    load_dotenv(backend_dir / ".env")

    if args.client_secrets and args.client_secrets.exists():
        flow = InstalledAppFlow.from_client_secrets_file(str(args.client_secrets), SCOPES)
    else:
        client_id = os.getenv("YT_CLIENT_ID", "")
        client_secret = os.getenv("YT_CLIENT_SECRET", "")
        if not client_id or not client_secret:
            print(
                "Error: Set YT_CLIENT_ID & YT_CLIENT_SECRET in backend/.env or pass --client-secrets.",
                file=sys.stderr,
            )
            return 1
        client_config = {
            "installed": {
                "client_id": client_id,
                "client_secret": client_secret,
                "auth_uri": "https://accounts.google.com/o/oauth2/auth",
                "token_uri": "https://oauth2.googleapis.com/token",
                "redirect_uris": ["http://localhost"],
            }
        }
        flow = InstalledAppFlow.from_client_config(client_config, SCOPES)

    creds = flow.run_local_server(
        port=0, prompt="select_account consent", access_type="offline"
    )
    refresh_token = creds.refresh_token
    if not refresh_token:
        print("Error: Google did not return a refresh_token.", file=sys.stderr)
        return 1

    env_path = backend_dir / ".env"
    if env_path.exists():
        lines = env_path.read_text(encoding="utf-8").splitlines()
    else:
        lines = []
    updated = False
    new_lines = []
    for ln in lines:
        if ln.strip().startswith("YT_REFRESH_TOKEN="):
            new_lines.append(f"YT_REFRESH_TOKEN={refresh_token}")
            updated = True
        else:
            new_lines.append(ln)
    if not updated:
        new_lines.append(f"YT_REFRESH_TOKEN={refresh_token}")
    env_path.write_text("\n".join(new_lines) + "\n", encoding="utf-8")

    print("\n=== Saved YT_REFRESH_TOKEN to backend/.env ===")
    print(f"YT_REFRESH_TOKEN={refresh_token}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
