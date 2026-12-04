-- Apply once after 003 (and 004 when change alerts are installed), with cron paused.
-- Preserve every delivery while allowing the same calendar label in different zones.
CREATE TABLE morning_deliveries_zoned (
    id CHAR(32) PRIMARY KEY,
    device_id CHAR(32) NOT NULL,
    account_id CHAR(32) NOT NULL,
    local_date CHAR(10) NOT NULL,
    time_zone VARCHAR(64) NOT NULL DEFAULT 'Europe/Helsinki',
    status VARCHAR(16) NOT NULL,
    attempts INT NOT NULL DEFAULT 0,
    next_attempt BIGINT NOT NULL,
    lease_until BIGINT NOT NULL DEFAULT 0,
    summary MEDIUMTEXT NULL,
    created_at BIGINT NOT NULL,
    sent_at BIGINT NULL,
    UNIQUE (device_id, local_date, time_zone)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
INSERT INTO morning_deliveries_zoned
    (id, device_id, account_id, local_date, status, attempts, next_attempt, lease_until, summary, created_at, sent_at)
SELECT id, device_id, account_id, local_date, status, attempts, next_attempt, lease_until, summary, created_at, sent_at
FROM morning_deliveries;
DROP TABLE morning_deliveries;
ALTER TABLE morning_deliveries_zoned RENAME TO morning_deliveries;
CREATE INDEX morning_pending ON morning_deliveries (status, next_attempt);
CREATE INDEX morning_account ON morning_deliveries (account_id, sent_at);
