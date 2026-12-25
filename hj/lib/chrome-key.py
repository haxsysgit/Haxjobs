#!/usr/bin/env python3
# Read the Chrome Safe Storage secret from the login keyring for the Linux Chrome password import.
# Prints one JSON line to stdout: {"ok": true, "secret": "..."} or {"ok": false, "error": "..."}. It never prints a
# saved website password. The caller keeps the secret in memory only.
import json, sys
try:
    import gi
    gi.require_version("Secret", "1")
    from gi.repository import Secret
    schema = Secret.Schema.new("chrome_libsecret_os_crypt_password_v2", Secret.SchemaFlags.NONE, {"application": Secret.SchemaAttributeType.STRING})
    secret = Secret.password_lookup_sync(schema, {"application": "chrome"}, None)
    if not secret:
        schema = Secret.Schema.new("chrome_libsecret_os_crypt_password_v1", Secret.SchemaFlags.NONE, {"application": Secret.SchemaAttributeType.STRING})
        secret = Secret.password_lookup_sync(schema, {"application": "chrome"}, None)
    if not secret:
        print(json.dumps({"ok": False, "error": "Chrome Safe Storage is not in the login keyring; unlock Chrome and try again"}))
    else:
        print(json.dumps({"ok": True, "secret": secret}))
except Exception as exc:
    print(json.dumps({"ok": False, "error": "could not read Chrome Safe Storage from the keyring: " + str(exc)[:180]}))
