USE [Bureaucracy];
GO

SET ANSI_WARNINGS ON;
SET XACT_ABORT ON;

IF OBJECT_ID(N'[BIRO225].[dbo].[DobavniceIzdaja]', N'U') IS NOT NULL
   AND OBJECT_ID(N'[BIRO223].[dbo].[Partner]', N'U') IS NOT NULL
BEGIN
    EXEC sys.sp_executesql N'
        UPDATE note
        SET KrajPartnerja = formatted.Location
        FROM [BIRO225].[dbo].[DobavniceIzdaja] AS note
        LEFT JOIN [BIRO223].[dbo].[Partner] AS partner ON partner.Sifra = note.SifraPartnerja
        CROSS APPLY (VALUES (NULLIF(TRIM(partner.Posta), N''''))) AS postal(Code)
        CROSS APPLY (VALUES (COALESCE(
            NULLIF(NULLIF(TRIM(note.KrajPartnerja), N''''), postal.Code),
            NULLIF(NULLIF(TRIM(partner.Kraj), N''''), postal.Code)
        ))) AS address(Location)
        CROSS APPLY (VALUES (LEFT(address.Location, CHARINDEX(N'' '', address.Location + N'' '') - 1))) AS first_word(Value)
        CROSS APPLY (VALUES (CASE
            WHEN LEFT(address.Location, LEN(postal.Code) + 1) = postal.Code + N'' ''
                THEN LEN(postal.Code)
            WHEN LEN(first_word.Value) BETWEEN 3 AND 10
                AND first_word.Value COLLATE Latin1_General_100_BIN2 LIKE N''%[0-9]%''
                AND first_word.Value COLLATE Latin1_General_100_BIN2 NOT LIKE N''%[^0-9A-Za-z-]%''
                AND LEN(address.Location) > LEN(first_word.Value)
                THEN LEN(first_word.Value)
            ELSE 0
        END)) AS prefix(Length)
        CROSS APPLY (VALUES (CASE
            WHEN prefix.Length > 0 THEN LEFT(address.Location, prefix.Length) + N'' ''
                + LTRIM(SUBSTRING(address.Location, prefix.Length + 1, LEN(address.Location)))
            ELSE postal.Code + N'' '' + address.Location
        END)) AS formatted(Location)
        WHERE formatted.Location IS NOT NULL
          AND (note.KrajPartnerja IS NULL
               OR CONVERT(varbinary(max), note.KrajPartnerja) <> CONVERT(varbinary(max), formatted.Location));';
END;
GO
