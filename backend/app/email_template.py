"""The verification email (plain text + branded HTML)."""

from html import escape

SUBJECT = "Your World Pulse Verification Code"


def text_body(code: str) -> str:
    return (
        "Hello,\n\n"
        "Welcome to World Pulse!\n\n"
        "Use the following verification code to access your account:\n\n"
        f"{code}\n\n"
        "This code expires in 5 minutes.\n\n"
        "If you did not request this code, you can safely ignore this email.\n\n"
        "Regards,\n"
        "World Pulse Team\n"
    )


def html_body(code: str) -> str:
    c = escape(code)
    spaced = " ".join(c)
    # Table layout and inline styles: what email clients render reliably. Black and ivory, like the site.
    return f"""<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>{SUBJECT}</title></head>
<body style="margin:0;padding:0;background:#000000;">
  <div style="display:none;max-height:0;overflow:hidden;">Your World Pulse code is {c}. It expires in 5 minutes.</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#000000;">
    <tr><td align="center" style="padding:40px 16px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">
        <tr><td align="center" style="padding-bottom:8px;font-family:Arial,Helvetica,sans-serif;font-size:26px;font-weight:800;letter-spacing:6px;color:#F5F2E9;">WORLD PULSE</td></tr>
        <tr><td align="center" style="padding-bottom:28px;font-family:Arial,Helvetica,sans-serif;font-size:11px;letter-spacing:4px;color:#9B978D;">THE WORLD, IN EVERY PULSE</td></tr>
        <tr><td style="border:1px solid #3a3833;border-radius:20px;background:#0b0b0a;padding:36px 32px;font-family:Arial,Helvetica,sans-serif;color:#F5F2E9;">
          <p style="margin:0 0 16px;font-size:16px;line-height:1.5;">Hello,</p>
          <p style="margin:0 0 16px;font-size:16px;line-height:1.5;">Welcome to World Pulse!</p>
          <p style="margin:0 0 20px;font-size:16px;line-height:1.5;">Use the following verification code to access your account:</p>
          <p style="margin:0 0 20px;text-align:center;">
            <span style="display:inline-block;padding:14px 22px;border:1px solid #F5F2E9;border-radius:12px;font-family:'Courier New',Courier,monospace;font-size:32px;font-weight:700;letter-spacing:6px;color:#F5F2E9;">{spaced}</span>
          </p>
          <p style="margin:0 0 16px;font-size:15px;line-height:1.5;color:#C9C5BB;">This code expires in 5 minutes.</p>
          <p style="margin:0 0 24px;font-size:15px;line-height:1.5;color:#C9C5BB;">If you did not request this code, you can safely ignore this email.</p>
          <p style="margin:0;font-size:15px;line-height:1.5;">Regards,<br>World Pulse Team</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>"""
