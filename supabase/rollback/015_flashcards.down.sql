-- Rolls back 015_flashcards.sql. Run by hand only; it deletes every deck, card and review.
-- Back up first if there is data: create table flashcards_backup as table flashcards; (and the other two)
begin;
drop table if exists flashcard_reviews;
drop table if exists flashcards;
drop table if exists flashcard_decks;
delete from schema_migrations where name = '015_flashcards.sql';
commit;
