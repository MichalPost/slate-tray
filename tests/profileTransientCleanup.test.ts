import assert from 'node:assert/strict'
import { shouldResetTransientImportState } from '../src/lib/profileTransientCleanup'

{
  assert.equal(
    shouldResetTransientImportState({
      previousProfilePath: '',
      nextProfilePath: '',
    }),
    false,
  )
}

{
  assert.equal(
    shouldResetTransientImportState({
      previousProfilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
      nextProfilePath: 'c:\\profiles\\public\\modsettings.lsx',
    }),
    false,
  )
}

{
  assert.equal(
    shouldResetTransientImportState({
      previousProfilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
      nextProfilePath: 'C:\\Profiles\\Honour\\modsettings.lsx',
    }),
    true,
  )
}

{
  assert.equal(
    shouldResetTransientImportState({
      previousProfilePath: 'C:\\Profiles\\Public\\modsettings.lsx',
      nextProfilePath: '',
    }),
    true,
  )
}
