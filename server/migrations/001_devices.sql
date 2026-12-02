CREATE TABLE IF NOT EXISTS devices (
    id CHAR(32) PRIMARY KEY,
    token_hash CHAR(64) NOT NULL UNIQUE,
    preferences TEXT NOT NULL,
    subscription BLOB NULL,
    created_at BIGINT NOT NULL,
    test_after BIGINT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS pairing_codes (
    code_hash CHAR(64) PRIMARY KEY,
    expires_at BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS pairing_limits (
    bucket CHAR(64) PRIMARY KEY,
    window_start BIGINT NOT NULL,
    attempts INT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
