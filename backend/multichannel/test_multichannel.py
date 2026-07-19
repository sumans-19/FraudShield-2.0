import sys
import os
import unittest

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from multichannel import session_store, entity_extractor, report_generator, language

class TestMultichannel(unittest.TestCase):
    def test_session_store(self):
        sid = session_store.create_session("web")
        self.assertIsNotNone(sid)
        session = session_store.get_session(sid)
        self.assertEqual(session["channel"], "web")
        
    def test_entity_extractor(self):
        text = "Hello, calling from CBI. Send Rs 50,000 to suspicious@ybl or account 123456789012. Call me back at 9876543210."
        entities = entity_extractor.extract_all_entities(text)
        self.assertIn("+919876543210", entities["scammer_numbers"])
        self.assertIn(50000.0, entities["amounts"])
        self.assertIn("suspicious@ybl", entities["upi_ids"])
        self.assertIn("123456789012", entities["bank_accounts"])
        self.assertIn("CBI", entities["impersonated_agencies"])
        
    def test_report_generator(self):
        ai = {
            "risk_level": "HIGH_RISK_SCAM",
            "risk_score": 90,
            "red_flags_detected": ["Caller claims to be from CBI"],
            "explanation": "CBI impersonation scam"
        }
        entities = {
            "scammer_numbers": ["+919876543210"],
            "amounts": [50000.0],
            "upi_ids": ["suspicious@ybl"],
            "bank_accounts": [],
            "impersonated_agencies": ["CBI"]
        }
        report = report_generator.build_report("CBI scam Rs 50,000", ai, entities, "web")
        self.assertEqual(report["financial"]["amount_demanded_inr"], 50000.0)
        self.assertIn("NCRP-", report["report_id"])
        self.assertIn("CBI", report["plain_text"])

if __name__ == "__main__":
    unittest.main()
