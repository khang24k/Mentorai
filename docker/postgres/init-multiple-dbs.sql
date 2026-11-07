-- Khởi tạo cơ sở dữ liệu cho academic-service bên cạnh PLMS_AuthDB mặc định
SELECT 'CREATE DATABASE "PLMS_AcademicDB"'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'PLMS_AcademicDB')\gexec

