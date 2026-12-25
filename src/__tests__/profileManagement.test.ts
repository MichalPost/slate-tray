import { describe, test } from 'bun:test'
import assert from 'node:assert/strict'
import { buildSuggestedProfileName, validateProfileName } from '../lib/profileManagement'

describe('profileManagement', () => {
  test('profileManagement core contract', () => {
    assert.equal(buildSuggestedProfileName('Public', ['Public', 'Public Copy']), 'Public Copy 2')

    assert.equal(
      validateProfileName('', {
        mode: 'create',
        existingNames: ['Public'],
      }).error,
      'Profile 名称不能为空',
    )

    assert.equal(
      validateProfileName('Public', {
        mode: 'create',
        existingNames: ['Public'],
      }).error,
      'Profile 名称已存在',
    )

    assert.equal(
      validateProfileName('Public', {
        mode: 'rename',
        currentName: 'Public',
        existingNames: ['Public', 'Tactician'],
      }).error,
      '请输入新的 Profile 名称',
    )

    assert.equal(
      validateProfileName('A/B', {
        mode: 'create',
        existingNames: [],
      }).error,
      'Profile 名称不能包含 Windows 非法文件名字符',
    )

    assert.equal(
      validateProfileName('CON', {
        mode: 'create',
        existingNames: [],
      }).error,
      'Profile 名称不能使用 Windows 保留设备名',
    )

    assert.equal(
      validateProfileName('Profile.', {
        mode: 'create',
        existingNames: [],
      }).error,
      'Profile 名称不能以空格或句点结尾',
    )

    const success = validateProfileName('Tactician Solo', {
      mode: 'copy',
      currentName: 'Tactician',
      existingNames: ['Public', 'Tactician'],
    })

    assert.equal(success.error, '')
    assert.equal(success.normalizedName, 'Tactician Solo')
  })
})
