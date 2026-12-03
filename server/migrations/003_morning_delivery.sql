-- Apply once after 002_google_accounts.sql. One delivery per phone/local date.
CREATE TABLE morning_deliveries (
    id CHAR(32) PRIMARY KEY,
    device_id CHAR(32) NOT NULL,
    account_id CHAR(32) NOT NULL,
    local_date CHAR(10) NOT NULL,
    status VARCHAR(16) NOT NULL,
    attempts INT NOT NULL DEFAULT 0,
    next_attempt BIGINT NOT NULL,
    lease_until BIGINT NOT NULL DEFAULT 0,
    summary MEDIUMTEXT NULL,
    created_at BIGINT NOT NULL,
    sent_at BIGINT NULL,
    UNIQUE (device_id, local_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE INDEX morning_pending ON morning_deliveries (status, next_attempt);
CREATE INDEX morning_account ON morning_deliveries (account_id, local_date);
