"""Rule-based scam / phishing message checker (SMS, WhatsApp, email text)."""
import re

PATTERNS = [
    (r"\b(otp|one[- ]time password|upi pin|mpin|cvv|card number|pin)\b", 35,
     "Asks for an OTP, PIN or card detail", "No genuine bank or UPI app ever asks for your OTP, PIN or CVV."),
    (r"\b(kyc|pan (update|card)|aadhaar (update|link)|account (will be |is )?(blocked|suspended|frozen|closed))\b", 25,
     "Threatens account block / urgent KYC update", "Banks do not block accounts through SMS links. Call the number on your card."),
    (r"\b(urgent|immediately|within \d+ ?(hours?|minutes?|mins?)|last chance|act now|expires? today)\b", 15,
     "Creates artificial urgency", "Scammers rush you so you do not think. Pause and verify."),
    (r"\b(lottery|lucky draw|you (have )?won|prize|reward points|cashback of|refund of)\b", 25,
     "Promises a prize, refund or cashback", "Unexpected prizes and refunds are a classic lure."),
    (r"(bit\.ly|tinyurl|t\.co/|goo\.gl|cutt\.ly|rb\.gy|https?://\d{1,3}(\.\d{1,3}){3})", 25,
     "Contains a shortened or IP-address link", "Hidden destinations are used to fake bank login pages."),
    (r"\b(anydesk|teamviewer|quicksupport|screen ?share|remote access)\b", 35,
     "Asks you to install a remote-access app", "Remote-access apps give scammers full control of your phone."),
    (r"\b(collect request|request money|scan (this )?qr|approve the request|enter (your )?pin to receive)\b", 30,
     "Asks you to approve a collect request / scan QR to 'receive' money", "You never enter a PIN to RECEIVE money."),
    (r"\b(customs|courier|parcel|fedex|dhl)\b.*\b(fee|charge|pay|held)\b", 20,
     "Courier / customs fee demand", "Verify directly on the courier's official website."),
    (r"\b(work from home|part[- ]time job|earn \u20b9?\d+|per day|task)\b.*\b(telegram|whatsapp|deposit|invest)\b", 20,
     "Task / job / investment scam pattern", "Real employers never ask you to deposit money first."),
]


def scan(text: str) -> dict:
    low = text.lower()
    score, hits = 0, []
    for pattern, weight, title, advice in PATTERNS:
        if re.search(pattern, low, flags=re.IGNORECASE | re.DOTALL):
            score += weight
            hits.append({"signal": title, "advice": advice})
    score = min(score, 100)
    if score >= 60:
        verdict, tip = "LIKELY SCAM", "Do not click, reply or pay. Report at cybercrime.gov.in or call 1930."
    elif score >= 25:
        verdict, tip = "SUSPICIOUS", "Verify through the official app or website before doing anything."
    else:
        verdict, tip = "NO OBVIOUS SCAM SIGNALS", "Still never share OTPs or PINs. This check is rule-based and not perfect."
    return {"score": score, "verdict": verdict, "tip": tip, "signals": hits}
