-- What smoke.e2e.ts needs in an otherwise empty database (CI): one state.
INSERT INTO countries (double_letter_code, triple_letter_code, name, ne_latitude, ne_longitude, sw_latitude, sw_longitude)
VALUES ('US', 'USA', 'United States', 49, -66, 24, -125);

INSERT INTO states (country_id, double_letter_code, triple_letter_code, name, ne_latitude, ne_longitude, sw_latitude, sw_longitude)
SELECT id, 'NY', 'NYS', 'New York', 45, -71, 40, -80 FROM countries;
