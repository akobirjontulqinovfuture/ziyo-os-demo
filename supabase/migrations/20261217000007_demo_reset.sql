-- The nightly demo reset runs as service_role and creates the demo org through the normal function.
grant execute on function app.create_organization(text, text) to service_role;
