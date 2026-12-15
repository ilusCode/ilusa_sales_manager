"""
Answers the permission cases with the rules of one Python API (ilusia-auth-api or
ilusia-data-api), so scripts/check-permissions.mjs can compare them with the service's.

Usage: python -I scripts/permissions_check.py <app/services/permissions.py> < cases.json

It loads that one file by its path, without importing the rest of the API, so it needs none of the
API's packages. It prints the answers as JSON; a rule the file does not have is `null`.
"""

import importlib.util
import inspect
import json
import sys


def load(path):
    spec = importlib.util.spec_from_file_location("api_permissions", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def main():
    rules = load(sys.argv[1])
    cases = json.load(sys.stdin)
    get = lambda name: getattr(rules, name, None)  # noqa: E731

    def table(value):
        return None if value is None else {key: list(items) for key, items in value.items()}

    checked = get("checked_permissions")
    takes_current = checked is not None and len(inspect.signature(checked).parameters) > 1
    permissions_of, can, can_save = get("permissions_of"), get("can"), get("can_save")
    all_permissions = get("all_permissions")

    answers = {
        "SECTIONS": table(get("SECTIONS")),
        "WRITERS": table(get("WRITERS")),
        "allPermissions": all_permissions() if all_permissions else None,
        "checkedPermissions": checked and [checked(value) for value in cases["values"]],
        "checkedPermissionsWithCurrent": (
            [checked(value, current) for value, current in cases["withCurrent"]]
            if takes_current
            else None
        ),
        "permissionsOf": permissions_of and [permissions_of(user) for user in cases["users"]],
        "can": can and [can(p, section, level) for p, section, level in cases["can"]],
        "canSave": can_save and [can_save(p, changes) for p, changes in cases["canSave"]],
    }
    json.dump(answers, sys.stdout)


if __name__ == "__main__":
    main()
