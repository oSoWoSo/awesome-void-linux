"""Run with: python3 -m unittest discover -s tests -p 'test_*.py'."""

import json
import unittest
from pathlib import Path
from unittest.mock import patch

from scripts.sync_stars import select_stars, sync_stars

PAGES = [
    [
        {"full_name": "void-linux/xbps", "description": "Package manager"},
        {"full_name": "owner/tool", "description": "A tool for VOID Linux"},
        {"full_name": "unrelated/repo", "description": "Not selected"},
    ],
    [
        {"full_name": "owner/void-tool", "description": None},
        {"full_name": "QaidVoid/dotfiles", "description": "Void Linux dotfiles"},
        {"full_name": "owner/void-ansible", "description": "Configuration"},
        {"full_name": "owner/playbook", "description": "Ansible for Void"},
        {"full_name": "void-linux/xbps", "description": "Duplicate entry"},
    ],
]


class StarsTests(unittest.TestCase):
    def test_selects_name_or_description_matches_from_all_pages(self):
        self.assertEqual(select_stars(PAGES), [
            ("void-linux/xbps", "Package manager"),
            ("owner/tool", "A tool for VOID Linux"),
            ("owner/void-tool", ""),
        ])

    def test_excludes_qaidvoid_and_ansible_case_insensitively(self):
        selected = [name for name, _ in select_stars(PAGES)]
        self.assertNotIn("QaidVoid/dotfiles", selected)
        self.assertNotIn("owner/void-ansible", selected)
        self.assertNotIn("owner/playbook", selected)

    def test_deduplicates_names_case_insensitively(self):
        pages = [[
            {"full_name": "void-linux/xbps", "description": None},
            {"full_name": "Void-Linux/XBPS", "description": "Duplicate"},
        ]]
        self.assertEqual(select_stars(pages), [("void-linux/xbps", "")])

    def test_rejects_empty_or_malformed_responses(self):
        for pages in [
            [],
            [[]],
            {"message": "API error"},
            [{"full_name": "void-linux/xbps"}],
            [[{}]],
            [["not a repository"]],
            [[{"full_name": "invalid name/void", "description": None}]],
            [[{"full_name": "owner/void", "description": ["not text"]}]],
        ]:
            with self.subTest(pages=pages), self.assertRaises((ValueError, TypeError)):
                select_stars(pages)

    def test_failed_validation_does_not_replace_last_good_list(self):
        for source in ["not json", "[]", '{"message": "API error"}']:
            with self.subTest(source=source), \
                    patch.object(Path, "read_text", return_value=source), \
                    patch.object(Path, "write_text") as write:
                with self.assertRaises(ValueError):
                    sync_stars(Path("source.json"), Path("stars.md"))
                write.assert_not_called()

    def test_generates_static_markdown_with_badges_and_source_link(self):
        with patch.object(Path, "read_text", return_value=json.dumps(PAGES)), \
                patch.object(Path, "write_text") as write:
            sync_stars(Path("source.json"), Path("stars.md"))
            content = write.call_args.args[0]
            self.assertIn("https://img.shields.io/github/stars/void-linux/xbps?", content)
            self.assertIn("[void-linux/xbps](https://github.com/void-linux/xbps) - Package manager", content)
            self.assertIn("https://github.com/zen0bit?tab=stars", content)
            self.assertNotIn("unrelated/repo", content)
            self.assertNotIn("<script", content)
            self.assertNotIn("awesome-stars#", content)

    def test_renders_descriptions_as_text_not_html_or_markdown(self):
        pages = [[{
            "full_name": "owner/void-tool",
            "description": '<script>alert(1)</script>\n[link](https://evil.example) **bold**',
        }]]
        with patch.object(Path, "read_text", return_value=json.dumps(pages)), \
                patch.object(Path, "write_text") as write:
            sync_stars(Path("source.json"), Path("stars.md"))
            content = write.call_args.args[0]
            self.assertIn("&lt;script&gt;", content)
            self.assertIn(r"\[link\]", content)
            self.assertIn(r"\*\*bold\*\*", content)
            self.assertNotIn("<script>", content)
            self.assertNotIn("\n[link]", content)


if __name__ == "__main__":
    unittest.main()
