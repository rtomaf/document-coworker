export { SkillRegistry } from './registry';
export { DocumentMapSkill } from './document-map';
export { EditChapterSkill } from './edit-chapter';
export { AdaptChapterForAudienceSkill } from './adapt-for-audience';
export { ScientificToneUpgradeSkill } from './scientific-tone';
export { SectionReviewSkill } from './section-review';
export { GlobalConsistencyPassSkill } from './global-consistency';
export { MergeApprovedChangesSkill } from './merge-approved';

import { Skill } from '../types/skill';
import { DocumentMapSkill } from './document-map';
import { EditChapterSkill } from './edit-chapter';
import { AdaptChapterForAudienceSkill } from './adapt-for-audience';
import { ScientificToneUpgradeSkill } from './scientific-tone';
import { SectionReviewSkill } from './section-review';
import { GlobalConsistencyPassSkill } from './global-consistency';
import { MergeApprovedChangesSkill } from './merge-approved';

export function getAllSkills(): Skill[] {
  return [
    DocumentMapSkill,
    EditChapterSkill,
    AdaptChapterForAudienceSkill,
    ScientificToneUpgradeSkill,
    SectionReviewSkill,
    GlobalConsistencyPassSkill,
    MergeApprovedChangesSkill,
  ];
}
