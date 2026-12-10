UPDATE companies
   SET approval_status = 'approved',
       approval_reason = NULL
 WHERE approval_status = 'pending';
