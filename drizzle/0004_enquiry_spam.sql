alter table enquiries drop constraint if exists enquiries_status_check;
alter table enquiries add constraint enquiries_status_check check (status in ('new', 'replied', 'closed', 'spam'));
