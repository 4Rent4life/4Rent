-- Account emails (welcome after sign-up, "your password was changed"). They are
-- logged in notification_log under their own event and always sent: a user
-- cannot switch off security notices.
alter type public.notification_event add value if not exists 'account';
