import json
import sys
from typing import Any
import sqlglot
from sqlglot.errors import ParseError

def main() -> None:
    for line in sys.stdin:
        try:
            request: dict[str, Any] = json.loads(line)
            tree = sqlglot.parse_one(str(request['sql']), read=str(request['dialect']))
            print(json.dumps({'ok': True, 'type': type(tree).__name__}), flush=True)
        except ParseError as error:
            detail = error.errors[0] if error.errors else {}
            print(json.dumps({'ok': False, 'error': detail.get('description') or str(error), 'line': detail.get('line'), 'col': detail.get('col')}), flush=True)
        except Exception as error:
            print(json.dumps({'ok': False, 'error': str(error)}), flush=True)

if __name__ == '__main__':
    main()
