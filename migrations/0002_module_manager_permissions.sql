-- Add explicit per-module manager permissions.
-- Apply after the base schema has created users, modules and module_managers.
ALTER TABLE module_managers ADD COLUMN can_read INTEGER NOT NULL DEFAULT 0 CHECK(can_read IN (0,1));
ALTER TABLE module_managers ADD COLUMN can_create INTEGER NOT NULL DEFAULT 0 CHECK(can_create IN (0,1));
ALTER TABLE module_managers ADD COLUMN can_update INTEGER NOT NULL DEFAULT 0 CHECK(can_update IN (0,1));
ALTER TABLE module_managers ADD COLUMN can_publish INTEGER NOT NULL DEFAULT 0 CHECK(can_publish IN (0,1));
