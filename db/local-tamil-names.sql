UPDATE catalog
SET body = json_set(
  body,
  '$.products',
  json((
    SELECT json_group_array(
      CASE
        WHEN coalesce(trim(json_extract(product.value, '$.tamilName')), '') = ''
          AND lower(json_extract(product.value, '$.name')) = 'orange marigold'
          THEN json_set(product.value, '$.tamilName', 'ஆரஞ்சு சாமந்தி')
        WHEN coalesce(trim(json_extract(product.value, '$.tamilName')), '') = ''
          AND lower(json_extract(product.value, '$.name')) = 'jasmine buds'
          THEN json_set(product.value, '$.tamilName', 'மல்லிகை')
        WHEN coalesce(trim(json_extract(product.value, '$.tamilName')), '') = ''
          AND lower(json_extract(product.value, '$.name')) = 'country rose'
          THEN json_set(product.value, '$.tamilName', 'நாட்டுரோஜா')
        WHEN coalesce(trim(json_extract(product.value, '$.name')), '') = 'Yellow chrysanthemum'
          AND coalesce(trim(json_extract(product.value, '$.tamilName')), '') = ''
          THEN json_set(product.value, '$.tamilName', 'மஞ்சள் செவ்வந்தி')
        WHEN coalesce(trim(json_extract(product.value, '$.tamilName')), '') = ''
          AND lower(json_extract(product.value, '$.name')) IN ('pink lotus', 'lotus')
          THEN json_set(product.value, '$.tamilName', 'தாமரை')
        WHEN coalesce(trim(json_extract(product.value, '$.tamilName')), '') = ''
          AND lower(json_extract(product.value, '$.name')) = 'crossandra'
          THEN json_set(product.value, '$.tamilName', 'கனகாம்பரம்')
        WHEN coalesce(trim(json_extract(product.value, '$.tamilName')), '') = ''
          AND lower(json_extract(product.value, '$.name')) IN ('white tuberose', 'tuberose')
          THEN json_set(product.value, '$.tamilName', 'சம்பங்கி')
        WHEN coalesce(trim(json_extract(product.value, '$.tamilName')), '') = ''
          AND lower(json_extract(product.value, '$.name')) IN ('purple orchid', 'orchid')
          THEN json_set(product.value, '$.tamilName', 'ஆர்க்கிட்')
        ELSE json(product.value)
      END
    )
    FROM json_each(catalog.body, '$.products') AS product
  ))
), revision = revision + 1
WHERE id = 1
  AND json_valid(body)
  AND EXISTS (
    SELECT 1 FROM json_each(catalog.body, '$.products') AS product
    WHERE coalesce(trim(json_extract(product.value, '$.tamilName')), '') = ''
      AND lower(json_extract(product.value, '$.name')) IN (
        'orange marigold', 'jasmine buds', 'country rose',
        'yellow chrysanthemum', 'pink lotus', 'lotus', 'crossandra',
        'white tuberose', 'tuberose', 'purple orchid', 'orchid'
      )
  );
