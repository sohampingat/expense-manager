CREATE OR REPLACE FUNCTION uuid_generate_v7()
RETURNS uuid
LANGUAGE plpgsql
AS $$
DECLARE
  v_unix_ms bigint;
  v_time_hex text;
  v_rand_hex text;
  v_variant_byte int;
  v_uuid_hex text;
BEGIN
  v_unix_ms := floor(extract(epoch from clock_timestamp()) * 1000);
  v_time_hex := lpad(to_hex(v_unix_ms), 12, '0');
  v_rand_hex := encode(gen_random_bytes(10), 'hex');
  v_variant_byte := (get_byte(gen_random_bytes(1), 0) & 63) | 128;

  v_uuid_hex :=
    substr(v_time_hex, 1, 8) ||
    substr(v_time_hex, 9, 4) ||
    '7' || substr(v_rand_hex, 1, 3) ||
    lpad(to_hex(v_variant_byte), 2, '0') || substr(v_rand_hex, 4, 2) ||
    substr(v_rand_hex, 6, 12);

  RETURN v_uuid_hex::uuid;
END;
$$;
