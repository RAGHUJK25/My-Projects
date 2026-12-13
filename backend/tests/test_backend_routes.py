import io
import asyncio
import os
import tempfile
import unittest
import uuid
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError

_test_root = tempfile.TemporaryDirectory()
_test_path = Path(_test_root.name)
os.environ["DATABASE_URL"] = f"sqlite:///{(_test_path / 'shop-deletion.db').as_posix()}"
os.environ["UPLOAD_DIR"] = (_test_path / "uploads").as_posix()

from fastapi import HTTPException, UploadFile

from app.database import SessionLocal, engine
from app.main import SHOP_IMAGE_DIR, _assistant_reply, _offline_assistant_reply, delete_owner_shop, replace_document
from app.models import Document, Notification, Order, Payment, Shop, ShopImage, User


class ShopDeletionTests(unittest.TestCase):
    def setUp(self):
        self.db = SessionLocal()
        unique_id = uuid.uuid4().hex
        self.owner = User(
            name="Shop Owner",
            email=f"owner-{unique_id}@example.test",
            password_hash="test-hash",
            role="owner",
        )
        self.other_owner = User(
            name="Other Owner",
            email=f"other-{unique_id}@example.test",
            password_hash="test-hash",
            role="owner",
        )
        self.customer = User(
            name="Customer",
            email=f"customer-{unique_id}@example.test",
            password_hash="test-hash",
            role="customer",
        )
        self.db.add_all([self.owner, self.other_owner, self.customer])
        self.db.flush()

        self.shop = Shop(
            owner_id=self.owner.id,
            name="Print Shop",
            address="Main Street",
            image_path=f"{unique_id}-main.png",
        )
        document = Document(
            customer_id=self.customer.id,
            filename="job.pdf",
            stored_path="unused.pdf",
            page_count=1,
            color_pages=0,
            bw_pages=1,
            blank_pages=0,
        )
        self.db.add_all([self.shop, document])
        self.db.flush()
        self.document_id = document.id

        self.order = Order(
            order_code=f"PW-{unique_id[:20]}",
            customer_id=self.customer.id,
            shop_id=self.shop.id,
            document_id=document.id,
            total_cost=2.0,
        )
        self.image = ShopImage(shop_id=self.shop.id, image_path=f"{unique_id}-photo.png")
        self.db.add_all([self.order, self.image])
        self.db.flush()
        self.payment = Payment(order_id=self.order.id, method="cash", amount_paise=200)
        self.notification = Notification(
            user_id=self.customer.id,
            order_id=self.order.id,
            kind="order_update",
            title="Order placed",
            message="Your order was placed.",
        )
        self.db.add_all([self.payment, self.notification])
        self.db.commit()

        self.shop_id = self.shop.id
        self.order_id = self.order.id
        self.payment_id = self.payment.id
        self.notification_id = self.notification.id
        self.image_id = self.image.id
        self.image_paths = [
            SHOP_IMAGE_DIR / self.shop.image_path,
            SHOP_IMAGE_DIR / self.image.image_path,
        ]
        for image_path in self.image_paths:
            image_path.write_bytes(b"test image")

    def tearDown(self):
        self.db.close()

    def test_deletes_owned_shop_and_associated_records(self):
        result = delete_owner_shop(self.shop_id, self.owner, self.db)

        self.assertEqual(result["deleted_orders"], 1)
        self.assertIsNone(self.db.get(Shop, self.shop_id))
        self.assertIsNone(self.db.get(Order, self.order_id))
        self.assertIsNone(self.db.get(Payment, self.payment_id))
        self.assertIsNone(self.db.get(Notification, self.notification_id))
        self.assertIsNone(self.db.get(ShopImage, self.image_id))
        self.assertTrue(all(not path.exists() for path in self.image_paths))
        self.assertIsNotNone(self.db.get(Document, self.document_id))

    def test_cannot_delete_another_owners_shop(self):
        with self.assertRaises(HTTPException) as error:
            delete_owner_shop(self.shop_id, self.other_owner, self.db)

        self.assertEqual(error.exception.status_code, 404)
        self.assertIsNotNone(self.db.get(Shop, self.shop_id))
        self.assertIsNotNone(self.db.get(Order, self.order_id))
        self.assertTrue(all(path.exists() for path in self.image_paths))

    def test_replaces_document_with_corrected_source(self):
        upload=UploadFile(file=io.BytesIO(b"Corrected print document"),filename="corrected.txt")

        result=asyncio.run(replace_document(self.document_id,upload,self.customer,self.db))

        document=self.db.get(Document,self.document_id)
        self.assertEqual(result["filename"],"corrected.txt")
        self.assertEqual(document.filename,"corrected.txt")
        self.assertEqual(document.page_count,1)
        self.assertTrue(Path(document.stored_path).is_file())


class AIProviderAuthorizationTests(unittest.TestCase):
    def test_offline_reply_handles_download_question(self):
        reply=_offline_assistant_reply([
            type("Message",(),{"role":"user","content":"How do I download my PDF?"})()
        ])

        self.assertIn("Offline PrintWise help",reply)
        self.assertIn("View document",reply)

    def test_provider_401_returns_configuration_guidance(self):
        error = HTTPError(
            "https://provider.test/v1/chat/completions",
            401,
            "Unauthorized",
            {},
            io.BytesIO(),
        )
        try:
            with patch.dict(os.environ, {"AI_API_KEY": "test-invalid-key", "OPENAI_API_KEY": ""}):
                with patch("app.main.urlopen", side_effect=error):
                    with self.assertRaises(HTTPException) as raised:
                        _assistant_reply("customer", [])
        finally:
            error.close()

        self.assertEqual(raised.exception.status_code, 502)
        self.assertIn("provider rejected the configured API key", raised.exception.detail)
        self.assertIn("AI_BASE_URL", raised.exception.detail)

    def test_provider_quota_429_returns_billing_guidance(self):
        error = HTTPError(
            "https://provider.test/v1/chat/completions",
            429,
            "Too Many Requests",
            {},
            io.BytesIO(b'{"error":{"code":"insufficient_quota"}}'),
        )
        try:
            with patch.dict(os.environ, {"AI_API_KEY": "test-key", "OPENAI_API_KEY": ""}):
                with patch("app.main.urlopen", side_effect=error):
                    with self.assertRaises(HTTPException) as raised:
                        _assistant_reply("customer", [])
        finally:
            error.close()

        self.assertEqual(raised.exception.status_code, 503)
        self.assertIn("billing, credits", raised.exception.detail)

    def test_provider_rate_limit_429_returns_retry_guidance(self):
        error = HTTPError(
            "https://provider.test/v1/chat/completions",
            429,
            "Too Many Requests",
            {},
            io.BytesIO(b'{"error":{"code":"rate_limit_exceeded"}}'),
        )
        try:
            with patch.dict(os.environ, {"AI_API_KEY": "test-key", "OPENAI_API_KEY": ""}):
                with patch("app.main.urlopen", side_effect=error):
                    with self.assertRaises(HTTPException) as raised:
                        _assistant_reply("customer", [])
        finally:
            error.close()

        self.assertEqual(raised.exception.status_code, 503)
        self.assertIn("rate or usage limit", raised.exception.detail)


def tearDownModule():
    engine.dispose()
    _test_root.cleanup()


if __name__ == "__main__":
    unittest.main()
