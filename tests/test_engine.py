import json
import subprocess
import sys
import unittest

class EngineTests(unittest.TestCase):
    def test_dialects(self) -> None:
        for dialect in ('oracle', 'mysql', 'postgres', 'sqlite'):
            with self.subTest(dialect=dialect):
                inputs = [dict(sql='SELECT 1', dialect=dialect), dict(sql='SELECT * FROM WHERE id =', dialect=dialect)]
                result = subprocess.run([sys.executable, 'engines/sqlglot/engine.py'], input=''.join(json.dumps(x)+'\n' for x in inputs), text=True, capture_output=True, check=True)
                rows = [json.loads(line) for line in result.stdout.splitlines()]
                self.assertTrue(rows[0]['ok'])
                self.assertFalse(rows[1]['ok'])

if __name__ == '__main__':
    unittest.main()
