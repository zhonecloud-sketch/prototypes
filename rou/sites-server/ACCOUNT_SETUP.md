# Account verification and password changes

Registration shows a six-digit security code in the game. The player enters
that code using the on-screen keypad to finish registration. This confirms the
registration step; it does not prove ownership of the entered email address.
Codes expire after 10 minutes, allow five attempts, and can be replaced after
60 seconds. Only a hash is saved, and each challenge belongs to its browser.
[rust/src/service.rs](rust/src/service.rs), [client](../client/account.js)

In **Account → Change password**, enter the current password, the new password
(at least 12 characters), and its confirmation. No security code is required.
The current device stays signed in; other sessions are revoked atomically with
the password change. A concurrent change cannot reuse an old password.
[rust/src/service.rs](rust/src/service.rs)

Signed-out password recovery is unavailable. Both legacy recovery endpoints
reject requests, including previously issued reset codes. Players who forget
their password must contact the developer for separate ownership checks.
[rust/src/service.rs](rust/src/service.rs)

Sites and the VPS use this same Rust service. No email provider, sending domain,
mailbox authorisation, or email secret is needed. The VPS manager verifies
on-screen verification mode after deployment. Updates retain database and
administrator settings while removing obsolete delivery settings from the
active configuration. Previous configuration backups stay private on the VPS.
[vps/configure-vps.py](vps/configure-vps.py), [vps/deploy.mjs](vps/deploy.mjs)
