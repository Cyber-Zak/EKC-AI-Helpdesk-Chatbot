"""Unit tests for scripts/validate_knowledge.py."""

import unittest
from pathlib import Path

from scripts.validate_knowledge import validate_content, validate_directory


VALID_DOC = """---
title: "Sample Topic"
source_file: "knowledge/raw/sample.pdf"
source_date: "2026-12-26"
verified: false
---

# Sample Topic

Official office contact: +91 9744 50 00 40, 0483-3013666, office@ekc.edu.in.
"""


class ValidateKnowledgeTests(unittest.TestCase):
    def test_valid_document_passes(self) -> None:
        self.assertEqual(validate_content("sample.md", VALID_DOC), [])

    def test_missing_frontmatter_fails(self) -> None:
        errors = validate_content("no-fm.md", "# Title\n\nBody text.")
        self.assertTrue(any("frontmatter" in e for e in errors))

    def test_missing_required_field_fails(self) -> None:
        doc = VALID_DOC.replace('source_date: "2026-12-26"\n', "")
        errors = validate_content("missing-date.md", doc)
        self.assertTrue(any("source_date" in e for e in errors))

    def test_verified_true_accepted(self) -> None:
        doc = VALID_DOC.replace("verified: false", "verified: true")
        self.assertEqual(validate_content("verified.md", doc), [])

    def test_invalid_verified_value_rejected(self) -> None:
        doc = VALID_DOC.replace("verified: false", "verified: yes")
        errors = validate_content("bad-verified.md", doc)
        self.assertTrue(any("verified" in e for e in errors))

    def test_invalid_date_rejected(self) -> None:
        doc = VALID_DOC.replace("2026-12-26", "26-12-2026")
        errors = validate_content("bad-date.md", doc)
        self.assertTrue(any("source_date" in e for e in errors))

    def test_unexpected_email_rejected(self) -> None:
        doc = VALID_DOC + "\nPersonal email: someone@example.com\n"
        errors = validate_content("bad-email.md", doc)
        self.assertTrue(any("someone@example.com" in e for e in errors))

    def test_unexpected_phone_rejected(self) -> None:
        doc = VALID_DOC + "\nPersonal mobile: +91 9876 54 32 10\n"
        errors = validate_content("bad-phone.md", doc)
        self.assertTrue(any("9876" in e for e in errors))

    def test_unformatted_phone_rejected(self) -> None:
        doc = VALID_DOC + "\nCall 9876543210\n"
        errors = validate_content("raw-phone.md", doc)
        self.assertTrue(any("9876543210" in e for e in errors))

    def test_aadhaar_like_id_rejected(self) -> None:
        doc = VALID_DOC + "\nID: 1234 5678 9012\n"
        errors = validate_content("aadhaar.md", doc)
        self.assertTrue(any("Aadhaar" in e or "1234" in e for e in errors))

    def test_pan_like_id_rejected(self) -> None:
        doc = VALID_DOC + "\nPAN: ABCDE1234F\n"
        errors = validate_content("pan.md", doc)
        self.assertTrue(any("PAN" in e for e in errors))

    def test_blocked_student_review_domain_rejected(self) -> None:
        doc = VALID_DOC + "\nSee https://zollege.in/reviews/example\n"
        errors = validate_content("blocked-domain.md", doc)
        self.assertTrue(any("zollege.in" in e for e in errors))

    def test_processed_directory_passes(self) -> None:
        count, errors = validate_directory(Path("knowledge/processed"))
        self.assertGreaterEqual(count, 1)
        self.assertEqual(errors, [])


if __name__ == "__main__":
    unittest.main()
