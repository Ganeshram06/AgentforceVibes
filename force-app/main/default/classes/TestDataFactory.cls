/**
 * Centralised factory for creating test SObject records.
 * All methods accept a doInsert flag — pass false when you need to set
 * additional fields before committing to the database.
 */
@IsTest
public class TestDataFactory {

    /**
     * Creates Account records with deterministic names for sort/filter testing.
     *
     * @param count    Number of accounts to create
     * @param doInsert Perform DML when true
     * @return         List of Account records (populated with Id when doInsert=true)
     */
    public static List<Account> createAccounts(Integer count, Boolean doInsert) {
        List<Account> accounts = new List<Account>();
        for (Integer i = 0; i < count; i++) {
            accounts.add(new Account(
                Name        = 'Test Account ' + String.valueOf(i).leftPad(4, '0'),
                Industry    = (Math.mod(i, 2) == 0) ? 'Technology' : 'Finance',
                Phone       = '555-' + String.valueOf(i).leftPad(4, '0'),
                AnnualRevenue = Decimal.valueOf(i * 10000)
            ));
        }
        if (doInsert) {
            insert accounts;
        }
        return accounts;
    }

    /**
     * Creates a standard user with the Salesforce profile for System.runAs tests.
     *
     * @param doInsert Perform DML when true
     * @return         User record
     */
    public static User createStandardUser(Boolean doInsert) {
        Profile standardProfile = [
            SELECT Id
            FROM Profile
            WHERE Name = 'Standard User'
            WITH USER_MODE
            LIMIT 1
        ];

        String uniqueSuffix = String.valueOf(Crypto.getRandomLong()).right(6);
        User testUser = new User(
            FirstName          = 'Test',
            LastName           = 'User' + uniqueSuffix,
            Alias              = 'tuser' + uniqueSuffix.right(3),
            Email              = 'testuser' + uniqueSuffix + '@example.com',
            Username           = 'testuser' + uniqueSuffix + '@example.com.test',
            EmailEncodingKey   = 'UTF-8',
            LanguageLocaleKey  = 'en_US',
            LocaleSidKey       = 'en_US',
            TimeZoneSidKey     = 'America/Los_Angeles',
            ProfileId          = standardProfile.Id
        );
        if (doInsert) {
            insert testUser;
        }
        return testUser;
    }
}
