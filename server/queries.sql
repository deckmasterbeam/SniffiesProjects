-- pending  reports

SELECT * FROM pending_reports WHERE status != 'validated' and status != 'rejected'
ORDER BY report_count DESC, last_reported_at DESC;

-- review report - scammer

BEGIN;

INSERT INTO validated_reports (reported_user_id, report_type, source_report_id, note)
SELECT reported_user_id, report_type, id, 'scammer'
FROM pending_reports
WHERE id = <X>;  -- the pending_reports.id you're promoting

UPDATE pending_reports
SET status = 'validated' -- validated  / rejected
WHERE id = <X>;

COMMIT;

-- review report - deleted account

BEGIN;

INSERT INTO validated_reports (reported_user_id, report_type, source_report_id, note)
SELECT reported_user_id, report_type, id, 'deleted'
FROM pending_reports
WHERE id = <X>;  -- the pending_reports.id you're promoting

UPDATE pending_reports
SET status = 'rejected' -- validated  / rejected
WHERE id = <X>;

COMMIT;

-- reverse a validated report

DELETE FROM validated_reports WHERE reported_user_id = '<USER_ID>';

-- block an abusive reporter (reason is a free-text note)

INSERT INTO blocked_reporters (sniffies_user_id, reason)
VALUES ('<USER_ID>', '<reason>');

-- distinct users -  last X days

WITH recent AS (
    SELECT user_id, version, client_type, occurred_at,
           ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY occurred_at DESC) AS rn
    FROM client_init_log
    WHERE occurred_at > NOW() - INTERVAL '7 days'   -- change 7 to X
)
SELECT r.user_id,
       al.description,
       COUNT(*) AS count,
       MIN(r.occurred_at) AS earliest_login,
       MAX(r.occurred_at) AS latest_login,
       MAX(r.version) FILTER (WHERE r.rn = 1) AS latest_version,
       MAX(r.client_type) FILTER (WHERE r.rn = 1) AS latest_client_type
FROM recent r
LEFT JOIN account_labels al ON al.user_id = r.user_id
GROUP BY r.user_id, al.description
ORDER BY count DESC;

-- block reporter

INSERT INTO blocked_reporters (sniffies_user_id, reason)
VALUES ('<user id>', 'spamming reports');

-- problem reports

SELECT id, reported_at, user_id, client_type, version, contact_email, description
FROM problem_reports
ORDER BY reported_at DESC;
