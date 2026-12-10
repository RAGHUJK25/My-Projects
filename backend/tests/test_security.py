import unittest

from app.security import hash_password, verify_password


class PasswordHashingTests(unittest.TestCase):
    def test_hashes_and_verifies_passwords(self):
        password = "PrintWise-Test-Password-2026!"
        hashed = hash_password(password)

        self.assertNotEqual(hashed, password)
        self.assertTrue(verify_password(password, hashed))
        self.assertFalse(verify_password("incorrect-password", hashed))


if __name__ == "__main__":
    unittest.main()
