# holdout-types: projectKindOf accuracy report

| id | expected | got | ok |
| --- | --- | --- | --- |
| H01 | website | website | true |
| H02 | website | website | true |
| H03 | website | website | true |
| H04 | web_app | website | false |
| H05 | web_app | website | false |
| H06 | web_app | website | false |
| H07 | mobile_app | website | false |
| H08 | mobile_app | mobile_app | true |
| H09 | mobile_app | design_branding | false |
| H10 | mobile_app | design_branding | false |
| H11 | design_branding | design_branding | true |
| H12 | design_branding | design_branding | true |
| H13 | design_branding | mobile_app | false |
| H14 | design_branding | design_branding | true |

Accuracy: 7/14
AI-drafted synthetic labels, not human-reviewed
