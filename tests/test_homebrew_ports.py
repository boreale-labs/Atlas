import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "tools"))
import homebrew_ports as ports  # noqa: E402


def games(*rows):
    """{words: {(ref, name, folder)}} as games_of() gives it."""
    found = {}
    for ref, name, folder in rows:
        found.setdefault(ports.words(name), set()).add((ref, name, folder))
    return found


class Ports(unittest.TestCase):
    def test_the_game_a_sheet_names(self):
        sheet = {"warns": ["game"], "needs": "Your own copy of Lamp Quest (GameCube)"}
        self.assertEqual(ports.wanted(sheet), ("Lamp Quest", ("gamecube",)))
        self.assertEqual(ports.wanted({"warns": ["game"], "summary": "Runs the Android version of Lamp Quest, from the user's own copy"}), ("Lamp Quest", None))
        self.assertIsNone(ports.wanted({"needs": "Your own copy of Lamp Quest (GameCube)"}))          # not a port
        self.assertIsNone(ports.wanted({"warns": ["game"], "summary": "Plays your stories"}))

    def test_one_game_or_none(self):
        table = games(("Q1", "Lamp Quest™", "gamecube"), ("steam/10", "Lamp Quest", "steam"), ("Q2", "Night", "snes"), ("Q3", "Night", "n64"))
        self.assertEqual(ports.one_game("lamp quest", None, table), ("Q1", "Lamp Quest™"))
        self.assertIsNone(ports.one_game("Night", None, table))                                        # two games of one name
        self.assertEqual(ports.one_game("Night", ("n64",), table), ("Q3", "Night"))                    # the platform says which
        self.assertIsNone(ports.one_game("Lamp Quest", ("n64",), table))
        self.assertIsNone(ports.one_game("Lamp", None, table))                                         # no part of a name

    def test_the_authors_line(self):
        readme = "# Lamp Quest NX\n\nhttps://example.org/lamp-quest\nA port of Lamp Quest, from your own copy.\n"
        self.assertEqual(ports.quoted(readme, "Lamp Quest"), (4, "A port of Lamp Quest, from your own copy."))
        self.assertIsNone(ports.quoted("A game about lamps.", "Lamp Quest"))


if __name__ == "__main__":
    unittest.main()
