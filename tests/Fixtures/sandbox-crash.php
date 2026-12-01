<?php

// Stand-in for sandbox/run.php that dies like PHP does on a fatal error (path included).
echo 'Fatal error: Allowed memory size exhausted in '.__FILE__.' on line 3';
exit(255);
