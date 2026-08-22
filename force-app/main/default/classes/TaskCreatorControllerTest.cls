@IsTest
private class TaskCreatorControllerTest {

    @TestSetup
    static void setupTestData() {
        Account acc = new Account(Name = 'Test Account for Tasks');
        insert acc;
    }

    @IsTest
    static void createTask_ValidInput_ReturnsTaskId() {
        Test.startTest();
        Id taskId = TaskCreatorController.createTask(
            'Follow up call', 'Not Started', 'Normal',
            String.valueOf(Date.today()), null, 'Test description'
        );
        Test.stopTest();

        Assert.isNotNull(taskId, 'createTask should return a non-null Id');
        Task created = [SELECT Id, Subject, Status, Priority FROM Task WHERE Id = :taskId];
        Assert.areEqual('Follow up call', created.Subject,  'Subject should match');
        Assert.areEqual('Not Started',   created.Status,   'Status should match');
        Assert.areEqual('Normal',        created.Priority, 'Priority should match');
    }

    @IsTest
    static void createTask_WithWhatId_LinksToRecord() {
        Account acc = [SELECT Id FROM Account LIMIT 1];

        Test.startTest();
        Id taskId = TaskCreatorController.createTask(
            'Account follow-up', 'Not Started', 'High',
            null, acc.Id, null
        );
        Test.stopTest();

        Task created = [SELECT Id, WhatId FROM Task WHERE Id = :taskId];
        Assert.areEqual(acc.Id, created.WhatId, 'WhatId should link to the Account');
    }

    @IsTest
    static void createTask_NullOptionalFields_Succeeds() {
        Test.startTest();
        Id taskId = TaskCreatorController.createTask(
            'Minimal task', null, null, null, null, null
        );
        Test.stopTest();

        Assert.isNotNull(taskId, 'Should succeed with only Subject provided');
        Task created = [SELECT Status, Priority FROM Task WHERE Id = :taskId];
        Assert.areEqual('Not Started', created.Status,   'Default status should be Not Started');
        Assert.areEqual('Normal',      created.Priority, 'Default priority should be Normal');
    }

    @IsTest
    static void createTask_BlankSubject_ThrowsAuraHandledException() {
        Test.startTest();
        try {
            TaskCreatorController.createTask('   ', 'Not Started', 'Normal', null, null, null);
            Assert.fail('Expected AuraHandledException for blank subject');
        } catch (AuraHandledException e) {
            Assert.isTrue(
                e.getMessage().containsIgnoreCase('Subject is required'),
                'Exception message should mention subject requirement'
            );
        }
        Test.stopTest();
    }

    @IsTest
    static void createTask_NullSubject_ThrowsAuraHandledException() {
        Test.startTest();
        try {
            TaskCreatorController.createTask(null, 'Not Started', 'Normal', null, null, null);
            Assert.fail('Expected AuraHandledException for null subject');
        } catch (AuraHandledException e) {
            Assert.isNotNull(e.getMessage(), 'Exception should have a message');
        }
        Test.stopTest();
    }

    @IsTest
    static void createTask_BulkInsert_AllSucceed() {
        List<Id> taskIds = new List<Id>();

        Test.startTest();
        for (Integer i = 0; i < 10; i++) {
            taskIds.add(TaskCreatorController.createTask(
                'Bulk Task ' + i, 'Not Started', 'Normal', null, null, null
            ));
        }
        Test.stopTest();

        Assert.areEqual(10, taskIds.size(), 'All 10 tasks should be created');
        Integer count = [SELECT COUNT() FROM Task WHERE Id IN :taskIds];
        Assert.areEqual(10, count, 'All 10 tasks should exist in the database');
    }
}
