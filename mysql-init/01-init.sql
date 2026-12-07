CREATE DATABASE IF NOT EXISTS db_employee CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS db_attendance CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

GRANT ALL PRIVILEGES ON db_employee.* TO 'wfh_user'@'%';
GRANT ALL PRIVILEGES ON db_attendance.* TO 'wfh_user'@'%';
FLUSH PRIVILEGES;
