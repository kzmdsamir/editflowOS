-- Create the database
CREATE DATABASE IF NOT EXISTS editflow_os;

-- Create the user (if not exists) and grant permissions
CREATE USER IF NOT EXISTS 'remoteuser' @'%' IDENTIFIED BY 'remotepass123';

GRANT ALL PRIVILEGES ON editflow_os.* TO 'remoteuser' @'%';

FLUSH PRIVILEGES;