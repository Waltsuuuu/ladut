-- Apply once after 003_morning_delivery.sql.
CREATE TABLE trail_change_state (
    device_id CHAR(32) NOT NULL,
    trail_id VARCHAR(20) NOT NULL,
    kind VARCHAR(16) NOT NULL,
    report_time VARCHAR(40) NOT NULL,
    value_key CHAR(64) NOT NULL,
    updated_at BIGINT NOT NULL,
    PRIMARY KEY (device_id, trail_id, kind)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE change_deliveries (
    id CHAR(32) PRIMARY KEY,
    device_id CHAR(32) NOT NULL,
    account_id CHAR(32) NOT NULL,
    trail_id VARCHAR(20) NOT NULL,
    kind VARCHAR(16) NOT NULL,
    fingerprint CHAR(64) NOT NULL,
    report MEDIUMTEXT NOT NULL,
    status VARCHAR(16) NOT NULL,
    attempts INT NOT NULL DEFAULT 0,
    next_attempt BIGINT NOT NULL,
    lease_until BIGINT NOT NULL DEFAULT 0,
    created_at BIGINT NOT NULL,
    expires_at BIGINT NOT NULL,
    sent_at BIGINT NULL,
    UNIQUE (device_id, trail_id, kind, fingerprint)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE INDEX change_pending ON change_deliveries (status, next_attempt);
