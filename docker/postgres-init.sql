-- La app usa un rol que no es superusuario: así Row Level Security aísla los
-- mazos privados y los de cada organización.
CREATE ROLE deckbuilder LOGIN PASSWORD 'deckbuilder';
CREATE DATABASE deckbuilder OWNER deckbuilder;
