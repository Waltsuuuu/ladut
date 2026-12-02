-- Apply once after 001_devices.sql. Existing anonymous devices are retained,
-- but cannot authenticate after the account release (the query joins accounts).
CREATE TABLE accounts (
    id CHAR(32) PRIMARY KEY,
    google_sub VARCHAR(255) NOT NULL UNIQUE,
    email VARCHAR(320) NOT NULL,
    preferences TEXT NOT NULL,
    created_at BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

ALTER TABLE devices ADD COLUMN account_id CHAR(32) NULL;
CREATE INDEX devices_account_id ON devices (account_id);

CREATE TABLE auth_limits (
    bucket CHAR(64) PRIMARY KEY,
    window_start BIGINT NOT NULL,
    attempts INT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
