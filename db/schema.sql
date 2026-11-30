-- =====================================================================
-- SIRI HOMES CRM — TOP LUXURY PROPERTY
-- MySQL 8.0+ / MariaDB 10.6+ schema. Can be imported in phpMyAdmin.
-- Lead-related data lives in base tables (t_*) and is read/written through
-- scoped VIEWS of the same name without the prefix. The views filter rows by
-- the signed-in user's scope (@app_emp / @app_scope set per transaction), giving
-- database-level lead privacy similar to row-level security.
-- =====================================================================
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE IF NOT EXISTS sequences (name VARCHAR(40) PRIMARY KEY, value BIGINT NOT NULL) ENGINE=InnoDB;
INSERT IGNORE INTO sequences VALUES ('lead_code', 1000), ('employee_code', 0);

CREATE TABLE IF NOT EXISTS roles (
  id INT AUTO_INCREMENT PRIMARY KEY, `key` VARCHAR(80) NOT NULL UNIQUE, name VARCHAR(80) NOT NULL, description VARCHAR(255) NULL,
  is_system TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS permissions (`key` VARCHAR(80) PRIMARY KEY, module VARCHAR(60) NOT NULL, description VARCHAR(255) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS role_permissions (
  role_id INT NOT NULL, permission_key VARCHAR(80) NOT NULL, PRIMARY KEY (role_id, permission_key),
  FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE, FOREIGN KEY (permission_key) REFERENCES permissions(`key`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS departments (
  id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(120) NOT NULL UNIQUE, is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS job_positions (
  id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(120) NOT NULL UNIQUE, department_id INT NULL, is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS employees (
  id CHAR(36) NOT NULL PRIMARY KEY,
  employee_code VARCHAR(20) NOT NULL UNIQUE, full_name VARCHAR(120) NOT NULL, avatar_url VARCHAR(500) NULL,
  gender VARCHAR(10) NULL CHECK (gender IN ('male','female','other')), nationality VARCHAR(80) NULL, phone VARCHAR(30) NULL,
  email VARCHAR(160) NOT NULL UNIQUE, address VARCHAR(300) NULL, emergency_contact_name VARCHAR(120) NULL, emergency_contact_phone VARCHAR(30) NULL,
  department_id INT NULL, position_id INT NULL, manager_id CHAR(36) NULL, joining_date DATE NULL,
  status VARCHAR(12) NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive','on_leave','suspended','resigned')),
  is_available TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3), deleted_at TIMESTAMP(3) NULL,
  KEY employees_manager_idx (manager_id), KEY employees_status_idx (status, deleted_at),
  FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL, FOREIGN KEY (position_id) REFERENCES job_positions(id) ON DELETE SET NULL,
  FOREIGN KEY (manager_id) REFERENCES employees(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS users (
  id CHAR(36) NOT NULL PRIMARY KEY, employee_id CHAR(36) NOT NULL UNIQUE, email VARCHAR(160) NOT NULL UNIQUE, password_hash VARCHAR(100) NOT NULL,
  role_id INT NOT NULL, is_active TINYINT(1) NOT NULL DEFAULT 1, token_version INT NOT NULL DEFAULT 0,
  last_login_at TIMESTAMP(3) NULL, failed_logins INT NOT NULL DEFAULT 0, locked_until TIMESTAMP(3) NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE, FOREIGN KEY (role_id) REFERENCES roles(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS lead_statuses (
  id INT AUTO_INCREMENT PRIMARY KEY, `key` VARCHAR(60) NOT NULL UNIQUE, name VARCHAR(80) NOT NULL, color VARCHAR(7) NOT NULL DEFAULT '#64748b',
  sort_order INT NOT NULL DEFAULT 0, is_system TINYINT(1) NOT NULL DEFAULT 0, is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS lead_sources (
  id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(80) NOT NULL UNIQUE, is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS property_types (
  id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(80) NOT NULL UNIQUE, is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS custom_fields (
  id INT AUTO_INCREMENT PRIMARY KEY, entity VARCHAR(20) NOT NULL DEFAULT 'lead', `key` VARCHAR(60) NOT NULL, label VARCHAR(80) NOT NULL,
  field_type VARCHAR(10) NOT NULL DEFAULT 'text' CHECK (field_type IN ('text','number','date','select')),
  options JSON NULL, is_required TINYINT(1) NOT NULL DEFAULT 0, sort_order INT NOT NULL DEFAULT 0, is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY cf_entity_key (entity, `key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------- leads (base table; use the `leads` view) ----------
CREATE TABLE IF NOT EXISTS t_leads (
  id CHAR(36) NOT NULL PRIMARY KEY, lead_code VARCHAR(20) NOT NULL UNIQUE,
  client_name VARCHAR(120) NOT NULL, country VARCHAR(80) NULL, phone VARCHAR(30) NOT NULL, phone_normalized VARCHAR(30) NOT NULL,
  alt_phone VARCHAR(30) NULL, email VARCHAR(160) NULL, address VARCHAR(300) NULL, nationality VARCHAR(80) NULL,
  preferred_contact VARCHAR(10) NULL CHECK (preferred_contact IN ('phone','whatsapp','email','sms')),
  interested_property VARCHAR(160) NULL, property_type_id INT NULL, preferred_location VARCHAR(160) NULL,
  budget_min DECIMAL(14,2) NULL, budget_max DECIMAL(14,2) NULL, bedrooms VARCHAR(10) NULL,
  purpose VARCHAR(12) NULL CHECK (purpose IN ('investment','personal')),
  buying_timeline VARCHAR(12) NULL CHECK (buying_timeline IN ('immediately','1_month','3_months','6_months','12_months','exploring')),
  source_id INT NULL, status_id INT NOT NULL, priority VARCHAR(8) NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high','urgent')),
  assigned_to CHAR(36) NULL, assigned_at TIMESTAMP(3) NULL, created_by CHAR(36) NULL,
  last_contact_at TIMESTAMP(3) NULL, next_follow_up_at TIMESTAMP(3) NULL, qualified_at TIMESTAMP(3) NULL, qualified_by CHAR(36) NULL,
  qualification_remarks TEXT NULL, won_at TIMESTAMP(3) NULL, lost_at TIMESTAMP(3) NULL, notes TEXT NULL, custom_data JSON NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3), deleted_at TIMESTAMP(3) NULL,
  -- duplicate prevention: one live lead per phone number (NULL once soft-deleted)
  phone_active VARCHAR(30) AS (IF(deleted_at IS NULL, phone_normalized, NULL)) STORED,
  UNIQUE KEY leads_phone_unique (phone_active),
  KEY leads_assigned_idx (assigned_to, deleted_at), KEY leads_status_idx (status_id), KEY leads_created_idx (created_at),
  KEY leads_next_fu_idx (next_follow_up_at), KEY leads_email_idx (email), KEY leads_name_idx (client_name), KEY leads_phone_norm_idx (phone_normalized),
  FOREIGN KEY (property_type_id) REFERENCES property_types(id) ON DELETE SET NULL, FOREIGN KEY (source_id) REFERENCES lead_sources(id) ON DELETE SET NULL,
  FOREIGN KEY (status_id) REFERENCES lead_statuses(id), FOREIGN KEY (assigned_to) REFERENCES employees(id) ON DELETE SET NULL,
  FOREIGN KEY (created_by) REFERENCES employees(id) ON DELETE SET NULL, FOREIGN KEY (qualified_by) REFERENCES employees(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS t_lead_assignments (
  id BIGINT AUTO_INCREMENT PRIMARY KEY, lead_id CHAR(36) NOT NULL, from_employee CHAR(36) NULL, to_employee CHAR(36) NULL, assigned_by CHAR(36) NULL,
  method VARCHAR(14) NOT NULL DEFAULT 'manual' CHECK (method IN ('manual','bulk','equal','round_robin','availability','group','auto')),
  note VARCHAR(500) NULL, created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY la_lead_idx (lead_id, created_at), KEY la_created_idx (created_at), KEY la_to_idx (to_employee),
  FOREIGN KEY (lead_id) REFERENCES t_leads(id) ON DELETE CASCADE, FOREIGN KEY (from_employee) REFERENCES employees(id) ON DELETE SET NULL,
  FOREIGN KEY (to_employee) REFERENCES employees(id) ON DELETE SET NULL, FOREIGN KEY (assigned_by) REFERENCES employees(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS lead_groups (
  id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(80) NOT NULL, description VARCHAR(400) NULL, color VARCHAR(7) NOT NULL DEFAULT '#0638C9',
  assigned_to CHAR(36) NULL, created_by CHAR(36) NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3), deleted_at TIMESTAMP(3) NULL,
  FOREIGN KEY (assigned_to) REFERENCES employees(id) ON DELETE SET NULL, FOREIGN KEY (created_by) REFERENCES employees(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS t_lead_group_members (
  group_id INT NOT NULL, lead_id CHAR(36) NOT NULL, added_by CHAR(36) NULL, created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (group_id, lead_id), KEY lgm_lead_idx (lead_id),
  FOREIGN KEY (group_id) REFERENCES lead_groups(id) ON DELETE CASCADE, FOREIGN KEY (lead_id) REFERENCES t_leads(id) ON DELETE CASCADE,
  FOREIGN KEY (added_by) REFERENCES employees(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS t_call_logs (
  id BIGINT AUTO_INCREMENT PRIMARY KEY, lead_id CHAR(36) NOT NULL, employee_id CHAR(36) NOT NULL,
  called_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), duration_seconds INT NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  call_status VARCHAR(16) NOT NULL CHECK (call_status IN ('connected','interested','not_interested','call_again','dnd','invalid_number','no_answer','busy','switched_off')),
  is_connected TINYINT(1) NOT NULL DEFAULT 0, direction VARCHAR(8) NOT NULL DEFAULT 'outbound' CHECK (direction IN ('outbound','inbound')),
  remarks TEXT NULL, next_follow_up_at TIMESTAMP(3) NULL, provider VARCHAR(30) NULL, provider_call_id VARCHAR(80) NULL, recording_url VARCHAR(500) NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY cl_lead_idx (lead_id, called_at), KEY cl_emp_idx (employee_id, called_at), KEY cl_called_idx (called_at),
  UNIQUE KEY cl_provider_uq (provider, provider_call_id),
  FOREIGN KEY (lead_id) REFERENCES t_leads(id) ON DELETE CASCADE, FOREIGN KEY (employee_id) REFERENCES employees(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS t_follow_ups (
  id BIGINT AUTO_INCREMENT PRIMARY KEY, lead_id CHAR(36) NOT NULL, employee_id CHAR(36) NOT NULL, due_at TIMESTAMP(3) NOT NULL,
  follow_up_type VARCHAR(12) NOT NULL DEFAULT 'call' CHECK (follow_up_type IN ('call','whatsapp','email','sms','meeting','site_visit','other')),
  status VARCHAR(12) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','completed','rescheduled','missed','cancelled')),
  remarks TEXT NULL, outcome TEXT NULL, completed_at TIMESTAMP(3) NULL, rescheduled_to BIGINT NULL, created_by CHAR(36) NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY fu_due_idx (status, due_at), KEY fu_emp_idx (employee_id, due_at), KEY fu_lead_idx (lead_id, due_at),
  FOREIGN KEY (lead_id) REFERENCES t_leads(id) ON DELETE CASCADE, FOREIGN KEY (employee_id) REFERENCES employees(id),
  FOREIGN KEY (rescheduled_to) REFERENCES t_follow_ups(id) ON DELETE SET NULL, FOREIGN KEY (created_by) REFERENCES employees(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS t_meetings (
  id BIGINT AUTO_INCREMENT PRIMARY KEY, lead_id CHAR(36) NOT NULL, employee_id CHAR(36) NOT NULL, scheduled_at TIMESTAMP(3) NOT NULL,
  location VARCHAR(300) NULL, meeting_type VARCHAR(10) NOT NULL DEFAULT 'physical' CHECK (meeting_type IN ('physical','online')), meeting_link VARCHAR(500) NULL,
  status VARCHAR(12) NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','confirmed','completed','rescheduled','cancelled','no_show')),
  remarks TEXT NULL, outcome TEXT NULL, completed_at TIMESTAMP(3) NULL, created_by CHAR(36) NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY mt_sched_idx (status, scheduled_at), KEY mt_emp_idx (employee_id, scheduled_at), KEY mt_lead_idx (lead_id, scheduled_at),
  FOREIGN KEY (lead_id) REFERENCES t_leads(id) ON DELETE CASCADE, FOREIGN KEY (employee_id) REFERENCES employees(id),
  FOREIGN KEY (created_by) REFERENCES employees(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS t_remarks (
  id BIGINT AUTO_INCREMENT PRIMARY KEY, lead_id CHAR(36) NOT NULL, employee_id CHAR(36) NULL, body TEXT NOT NULL, is_pinned TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY rm_lead_idx (lead_id, created_at),
  FOREIGN KEY (lead_id) REFERENCES t_leads(id) ON DELETE CASCADE, FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS t_sales (
  id BIGINT AUTO_INCREMENT PRIMARY KEY, lead_id CHAR(36) NOT NULL, employee_id CHAR(36) NULL, property_name VARCHAR(200) NOT NULL,
  property_value DECIMAL(14,2) NOT NULL CHECK (property_value >= 0), deal_amount DECIMAL(14,2) NOT NULL CHECK (deal_amount >= 0),
  commission DECIMAL(14,2) NOT NULL DEFAULT 0 CHECK (commission >= 0), deal_date DATE NOT NULL,
  payment_status VARCHAR(10) NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending','partial','paid','refunded')),
  deal_status VARCHAR(10) NOT NULL DEFAULT 'booked' CHECK (deal_status IN ('pending','booked','closed','cancelled')),
  notes TEXT NULL, created_by CHAR(36) NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3), deleted_at TIMESTAMP(3) NULL,
  KEY sales_date_idx (deal_date), KEY sales_emp_idx (employee_id), KEY sales_lead_idx (lead_id),
  FOREIGN KEY (lead_id) REFERENCES t_leads(id), FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE SET NULL,
  FOREIGN KEY (created_by) REFERENCES employees(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------- HR ----------
CREATE TABLE IF NOT EXISTS attendance (
  id BIGINT AUTO_INCREMENT PRIMARY KEY, employee_id CHAR(36) NOT NULL, work_date DATE NOT NULL,
  check_in_at TIMESTAMP(3) NULL, check_out_at TIMESTAMP(3) NULL, worked_minutes INT NULL,
  status VARCHAR(10) NOT NULL DEFAULT 'present' CHECK (status IN ('present','late','absent','half_day','on_leave','holiday')),
  is_late TINYINT(1) NOT NULL DEFAULT 0, is_early_departure TINYINT(1) NOT NULL DEFAULT 0, notes VARCHAR(500) NULL, edited_by CHAR(36) NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY attendance_emp_date (employee_id, work_date), KEY attendance_date_idx (work_date),
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE, FOREIGN KEY (edited_by) REFERENCES employees(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS leave_requests (
  id BIGINT AUTO_INCREMENT PRIMARY KEY, employee_id CHAR(36) NOT NULL,
  leave_type VARCHAR(10) NOT NULL CHECK (leave_type IN ('annual','sick','casual','unpaid','maternity','paternity','other')),
  start_date DATE NOT NULL, end_date DATE NOT NULL, reason TEXT NULL,
  status VARCHAR(10) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','cancelled')),
  reviewed_by CHAR(36) NULL, reviewed_at TIMESTAMP(3) NULL, review_note TEXT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CHECK (end_date >= start_date), KEY leave_emp_idx (employee_id, start_date),
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE, FOREIGN KEY (reviewed_by) REFERENCES employees(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS holidays (
  id INT AUTO_INCREMENT PRIMARY KEY, holiday_date DATE NOT NULL UNIQUE, name VARCHAR(80) NOT NULL, created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------- notifications / logs / settings ----------
CREATE TABLE IF NOT EXISTS notifications (
  id BIGINT AUTO_INCREMENT PRIMARY KEY, employee_id CHAR(36) NOT NULL, type VARCHAR(40) NOT NULL, title VARCHAR(200) NOT NULL,
  body TEXT NULL, link VARCHAR(300) NULL, dedupe_key VARCHAR(80) NULL, read_at TIMESTAMP(3) NULL, created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY notif_emp_idx (employee_id, created_at), UNIQUE KEY notif_dedupe_uq (employee_id, dedupe_key),
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS announcements (
  id BIGINT AUTO_INCREMENT PRIMARY KEY, title VARCHAR(200) NOT NULL, body TEXT NOT NULL, created_by CHAR(36) NULL, created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (created_by) REFERENCES employees(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS activity_logs (
  id BIGINT AUTO_INCREMENT PRIMARY KEY, actor_id CHAR(36) NULL, entity VARCHAR(40) NOT NULL, entity_id VARCHAR(64) NULL, lead_id CHAR(36) NULL,
  action VARCHAR(40) NOT NULL, description TEXT NOT NULL, meta JSON NULL, ip VARCHAR(64) NULL, created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY act_lead_idx (lead_id, created_at), KEY act_actor_idx (actor_id, created_at), KEY act_created_idx (created_at), KEY act_entity_idx (entity),
  FOREIGN KEY (actor_id) REFERENCES employees(id) ON DELETE SET NULL, FOREIGN KEY (lead_id) REFERENCES t_leads(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS system_settings (
  `key` VARCHAR(40) PRIMARY KEY, value JSON NOT NULL, updated_by CHAR(36) NULL,
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  FOREIGN KEY (updated_by) REFERENCES employees(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

SET FOREIGN_KEY_CHECKS = 1;

-- =====================================================================
-- LEAD SCOPE — database-level visibility (works without SUPER / stored functions)
-- Each request's transaction registers its connection in app_session with the
-- signed-in employee and scope ('all' | 'team' | 'own'). The views below only
-- return — and only accept writes for — rows inside that scope.
-- =====================================================================
CREATE TABLE IF NOT EXISTS app_session (
  conn_id BIGINT UNSIGNED NOT NULL PRIMARY KEY, emp CHAR(36) NULL, scope VARCHAR(8) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE OR REPLACE VIEW leads AS SELECT l.* FROM t_leads l WHERE EXISTS (
  SELECT 1 FROM app_session s WHERE s.conn_id = CONNECTION_ID() AND (
    s.scope = 'all'
    OR (s.scope = 'team' AND (l.assigned_to IS NULL OR l.assigned_to = s.emp OR l.created_by = s.emp
        OR l.assigned_to IN (SELECT e.id FROM employees e WHERE e.manager_id = s.emp)))
    OR (s.scope = 'own' AND (l.assigned_to = s.emp OR (l.assigned_to IS NULL AND l.created_by = s.emp)))))
WITH CHECK OPTION;

CREATE OR REPLACE VIEW call_logs AS SELECT c.* FROM t_call_logs c WHERE EXISTS (SELECT 1 FROM leads v WHERE v.id = c.lead_id) WITH CHECK OPTION;
CREATE OR REPLACE VIEW follow_ups AS SELECT c.* FROM t_follow_ups c WHERE EXISTS (SELECT 1 FROM leads v WHERE v.id = c.lead_id) WITH CHECK OPTION;
CREATE OR REPLACE VIEW meetings AS SELECT c.* FROM t_meetings c WHERE EXISTS (SELECT 1 FROM leads v WHERE v.id = c.lead_id) WITH CHECK OPTION;
CREATE OR REPLACE VIEW remarks AS SELECT c.* FROM t_remarks c WHERE EXISTS (SELECT 1 FROM leads v WHERE v.id = c.lead_id) WITH CHECK OPTION;
CREATE OR REPLACE VIEW sales AS SELECT c.* FROM t_sales c WHERE EXISTS (SELECT 1 FROM leads v WHERE v.id = c.lead_id) WITH CHECK OPTION;
CREATE OR REPLACE VIEW lead_assignments AS SELECT c.* FROM t_lead_assignments c WHERE EXISTS (SELECT 1 FROM leads v WHERE v.id = c.lead_id) WITH CHECK OPTION;
CREATE OR REPLACE VIEW lead_group_members AS SELECT c.* FROM t_lead_group_members c WHERE EXISTS (SELECT 1 FROM leads v WHERE v.id = c.lead_id) WITH CHECK OPTION;

-- Non-sensitive projection of users (no password hash) for joins
CREATE OR REPLACE VIEW user_roles AS SELECT id, employee_id, email, role_id, is_active, last_login_at, locked_until, created_at FROM users;
