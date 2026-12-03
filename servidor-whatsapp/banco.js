const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = 'https://sygtwdcdjtbslcavelqp.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN5Z3R3ZGNkanRic2xjYXZlbHFwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzUwNzQxNTgsImV4cCI6MjA5MDY1MDE1OH0.TlvsoZkzLjKimaqvqMrekWLlWL7dvOfLtimJOTr8htU';
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

const clienteCom = chave => createClient(SUPABASE_URL, chave);

module.exports = { supabase, SUPABASE_URL, SUPABASE_KEY, clienteCom };
