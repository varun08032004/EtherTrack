-- 018_asset_eligibility_rules.sql
-- Seed default eligibility rules (table created in 017)

-- Seed default eligibility rules
INSERT INTO asset_eligibility_rules (scheme, instrument_type, criteria, description, is_active, priority, effective_from, effective_to, created_by) VALUES
-- VCM Rules
('VCM', 'VCM_CREDIT', 
 '{"registry": {"in": ["VCS", "GS", "CDM", "ACR"]}, "vintage": {"gte": 2015}, "status": {"eq": "active"}}',
 'Standard VCM eligibility', TRUE, 10, '2020-01-01', NULL, NULL),

-- CCTS Offset Rules  
('CCTS_OFFSET', 'CCTS_OFFSET_CCC',
 '{"registry": {"eq": "ICM"}, "ccts_category": {"eq": "offset"}, "status": {"eq": "active"}}',
 'CCTS Offset CCC eligibility', TRUE, 10, '2024-01-01', NULL, NULL),

-- CCTS Compliance Rules
('CCTS_COMPLIANCE', 'CCTS_COMPLIANCE_CCC',
 '{"registry": {"eq": "ICM"}, "ccts_category": {"eq": "compliance"}, "status": {"eq": "active"}}',
 'CCTS Compliance CCC eligibility', TRUE, 10, '2024-01-01', NULL, NULL),

-- Article 6
('ARTICLE_6', 'ARTICLE_6_ITMO',
 '{"corresponding_adjustment": {"eq": "authorized"}, "registry": {"in": ["VCS", "GS", "ICM"]}}',
 'Article 6 ITMO eligibility', TRUE, 10, '2024-01-01', NULL, NULL),

-- CORSIA
('CORSIA', 'CORSIA_ELIGIBLE',
 '{"corsia_eligible": {"eq": true}, "registry": {"in": ["VCS", "GS", "CDM", "ACR"]}}',
 'CORSIA eligible credits', TRUE, 10, '2024-01-01', NULL, NULL)

ON CONFLICT (scheme, instrument_type, priority) DO NOTHING;